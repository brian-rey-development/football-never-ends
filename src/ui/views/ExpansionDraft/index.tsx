import type { ReactNode } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	DecisionFlowLayout,
	EmptyState,
	FormField,
	NumberField,
	SectionHeading,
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
import {
	GodModeLink,
	TeamSection,
	godModeWarningsOf,
	teamTitle,
} from "./TeamSection.tsx";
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

const AddTeam = (panel: StateProps) => (
	<Cluster gap="sm">
		<Select
			aria-label={copy.expansionDraft.addTeam}
			value={panel.state.addAbbrev}
			onChange={(e) => panel.state.setAddAbbrev(e.target.value)}
		>
			<option value={BLANK_TEAM}>{copy.expansionDraft.blankTeam}</option>
			<BuiltInOptions {...panel} />
		</Select>
		<Button onClick={() => void panel.state.add()}>
			{copy.expansionDraft.addTeam}
		</Button>
	</Cluster>
);

type SettingProps = {
	label: string;
	value: string;
	onChange: (value: string) => void;
	disabled: boolean;
};

const SettingField = ({ label, value, onChange, disabled }: SettingProps) => (
	<FormField compact label={label}>
		<NumberField
			label={label}
			value={value}
			onChange={onChange}
			min={0}
			max={MAX_PLAYERS}
			disabled={disabled}
		/>
	</FormField>
);

const Settings = ({ state }: { state: ExpansionDraftState }) => (
	<Stack gap="md">
		<SectionHeading>{copy.expansionDraft.settingsHeading}</SectionHeading>
		<Cluster gap="md">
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
		</Cluster>
		{state.locked ? <LockedNote /> : null}
	</Stack>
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

const NewTeams = ({ props, state }: StateProps) =>
	state.teams.map((team, i) => (
		<TeamSection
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
	const flagged = state.teams.find(
		(t) => godModeWarningsOf(t, props, state.godMode).length > 0,
	);
	return (
		<Button
			variant="primary"
			busy={state.busy}
			disabled={state.teams.length === 0 || flagged !== undefined}
			reason={
				flagged
					? fill(copy.expansionDraft.unavailable.teamWarnings, {
							team: teamTitle(flagged),
						})
					: copy.expansionDraft.unavailable.noTeams
			}
			onClick={() => void state.advance()}
		>
			{copy.expansionDraft.advance}
		</Button>
	);
};

const Frame = ({
	meta,
	actions,
	children,
}: {
	meta?: string;
	actions: ReactNode;
	children: ReactNode;
}) => (
	<DecisionFlowLayout
		header={{ title: copy.expansionDraft.title, meta }}
		actions={actions}
	>
		{children}
	</DecisionFlowLayout>
);

const Setup = ({ props }: { props: Props }) => {
	const state = useExpansionDraftState(props);
	return (
		<Frame
			meta={copy.expansionDraft.intro}
			actions={<AdvanceButton props={props} state={state} />}
		>
			<Stack gap="lg">
				<Settings state={state} />
				<NewTeams props={props} state={state} />
				<Stack gap="md">
					<SectionHeading>{copy.expansionDraft.addTeam}</SectionHeading>
					<AddTeam props={props} state={state} />
				</Stack>
				<Text tone="worse" as="p">
					{copy.expansionDraft.consequence}
				</Text>
			</Stack>
		</Frame>
	);
};

const ExpansionDraft = (props: Props) => {
	const { phase } = useLocal(["phase"]);
	if (phase !== PHASE.PRESEASON && phase !== PHASE.DRAFT_LOTTERY) {
		return (
			<Frame actions={null}>
				<EmptyState>{copy.expansionDraft.phaseDisabled}</EmptyState>
			</Frame>
		);
	}
	return <Setup props={props} />;
};

export default ExpansionDraft;
