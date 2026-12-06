import type { View } from "@fne/contract";
import {
	Button,
	Grid,
	LabeledField,
	NumberField,
	Page,
	PageHeader,
	Panel,
	Select,
	Stack,
	Text,
} from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import { TeamsSplitNorthAmericaWorld } from "../../components/TeamsSplitNorthAmericaWorld.tsx";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { richInline } from "../../util/richText.tsx";
import { getNumTeamsByDid } from "../ManageTeams/TeamForm.tsx";
import { GodModeLink, TeamPanel, godModeWarningsOf } from "./TeamPanel.tsx";
import {
	BLANK_TEAM,
	useExpansionDraftState,
	type ExpansionDraftState,
} from "./useExpansionDraftState.ts";

type Props = View<"expansionDraft">;

const MAX_PLAYERS = 999;

const optionLabel = (t: { region: string; name: string; tid?: number }) => {
	const team = `${t.region} ${t.name}`;
	return t.tid === undefined
		? team
		: fill(copy.expansionDraft.inactiveTeam, { team });
};

type StateProps = { props: Props; state: ExpansionDraftState };

const BuiltInOptions = ({ props, state }: StateProps) => {
	const used = state.teams.map((t) => t.abbrev);
	return (
		<TeamsSplitNorthAmericaWorld
			teams={props.builtInTeams.filter((t) => !used.includes(t.abbrev))}
			option={(t) => (
				<option key={t.abbrev} value={t.abbrev}>
					{optionLabel(t)}
				</option>
			)}
		/>
	);
};

const AddTeamPanel = (panel: StateProps) => (
	<Panel title={copy.expansionDraft.addTeam} span={4}>
		<Stack gap="md">
			<Select
				aria-label={copy.expansionDraft.addTeam}
				value={panel.state.addAbbrev}
				onChange={(e) => panel.state.setAddAbbrev(e.target.value)}
			>
				<option value={BLANK_TEAM}>{copy.expansionDraft.blankTeam}</option>
				<BuiltInOptions {...panel} />
			</Select>
			<Button variant="primary" onClick={() => void panel.state.add()}>
				{copy.expansionDraft.addTeam}
			</Button>
		</Stack>
	</Panel>
);

type SettingProps = {
	label: string;
	value: string;
	onChange: (value: string) => void;
	disabled: boolean;
};

const SettingField = ({ label, value, onChange, disabled }: SettingProps) => (
	<LabeledField label={label}>
		<NumberField
			label={label}
			value={value}
			onChange={onChange}
			min={0}
			max={MAX_PLAYERS}
			disabled={disabled}
		/>
	</LabeledField>
);

const SettingsPanel = ({ state }: { state: ExpansionDraftState }) => (
	<Panel title={copy.expansionDraft.settingsHeading} span={6}>
		<Stack gap="md">
			<SettingField
				label={copy.expansionDraft.numProtected}
				value={state.numProtected}
				onChange={(v) => void state.changeProtected(v)}
				disabled={state.locked}
			/>
			<SettingField
				label={copy.expansionDraft.numPerTeam}
				value={state.numPerTeam}
				onChange={(v) => void state.changePerTeam(v)}
				disabled={state.locked}
			/>
			{state.locked ? <LockedNote /> : null}
		</Stack>
	</Panel>
);

const LockedNote = () => (
	<Text tone="sub" as="p">
		{richInline(copy.expansionDraft.settingsLocked, { link: <GodModeLink /> })}
	</Text>
);

const numTeamsOf = (props: Props, state: ExpansionDraftState) =>
	getNumTeamsByDid([
		...props.activeTeamDids,
		...state.teams.map((t) => Number.parseInt(t.did)),
	]);

const TeamPanels = ({ props, state }: StateProps) =>
	state.teams.map((team, i) => (
		<TeamPanel
			key={i}
			index={i}
			team={team}
			props={props}
			numTeamsByDid={numTeamsOf(props, state)}
			multiTeamMode={state.multiTeamMode}
			godMode={state.godMode}
			edit={state.edit}
			toggleControl={state.toggleControl}
			remove={state.remove}
		/>
	));

const AdvanceButton = ({ props, state }: StateProps) => {
	const blocked = state.teams.some(
		(t) => godModeWarningsOf(t, props, state.godMode).length > 0,
	);
	return (
		<Button
			variant="primary"
			busy={state.busy}
			disabled={state.teams.length === 0 || blocked}
			reason={
				state.teams.length === 0
					? copy.expansionDraft.unavailable.noTeams
					: copy.expansionDraft.unavailable.teamWarnings
			}
			onClick={() => void state.advance()}
		>
			{copy.expansionDraft.advance}
		</Button>
	);
};

const Setup = ({ props }: { props: Props }) => {
	const state = useExpansionDraftState(props);
	return (
		<Page>
			<PageHeader
				title={copy.expansionDraft.title}
				meta={copy.expansionDraft.intro}
				actions={<AdvanceButton props={props} state={state} />}
			/>
			<Grid>
				<TeamPanels props={props} state={state} />
				<AddTeamPanel props={props} state={state} />
				<SettingsPanel state={state} />
			</Grid>
		</Page>
	);
};

const ExpansionDraft = (props: Props) => {
	const { phase } = useLocal(["phase"]);
	if (phase !== PHASE.PRESEASON && phase !== PHASE.DRAFT_LOTTERY) {
		return (
			<Page>
				<PageHeader title={copy.expansionDraft.title} />
				<Panel>
					<Text tone={undefined} as="p">
						{copy.expansionDraft.phaseDisabled}
					</Text>
				</Panel>
			</Page>
		);
	}
	return <Setup props={props} />;
};

export default ExpansionDraft;
