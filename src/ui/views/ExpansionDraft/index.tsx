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

const AddTeamPanel = ({
	props,
	state,
}: {
	props: Props;
	state: ExpansionDraftState;
}) => {
	const used = state.teams.map((t) => t.abbrev);
	return (
		<Panel title={copy.expansionDraft.addTeam} span={4}>
			<Stack gap="md">
				<Select
					aria-label={copy.expansionDraft.addTeam}
					value={state.addAbbrev}
					onChange={(e) => state.setAddAbbrev(e.target.value)}
				>
					<option value={BLANK_TEAM}>{copy.expansionDraft.blankTeam}</option>
					<TeamsSplitNorthAmericaWorld
						teams={props.builtInTeams.filter((t) => !used.includes(t.abbrev))}
						option={(t) => (
							<option key={t.abbrev} value={t.abbrev}>
								{optionLabel(t)}
							</option>
						)}
					/>
				</Select>
				<Button variant="primary" onClick={() => void state.add()}>
					{copy.expansionDraft.addTeam}
				</Button>
			</Stack>
		</Panel>
	);
};

const SettingsPanel = ({ state }: { state: ExpansionDraftState }) => (
	<Panel title={copy.expansionDraft.settingsHeading} span={6}>
		<Stack gap="md">
			<LabeledField label={copy.expansionDraft.numProtected}>
				<NumberField
					label={copy.expansionDraft.numProtected}
					value={state.numProtected}
					onChange={(v) => void state.changeProtected(v)}
					min={0}
					max={MAX_PLAYERS}
					disabled={state.locked}
				/>
			</LabeledField>
			<LabeledField label={copy.expansionDraft.numPerTeam}>
				<NumberField
					label={copy.expansionDraft.numPerTeam}
					value={state.numPerTeam}
					onChange={(v) => void state.changePerTeam(v)}
					min={0}
					max={MAX_PLAYERS}
					disabled={state.locked}
				/>
			</LabeledField>
			{state.locked ? (
				<Text tone="sub" as="p">
					{richInline(copy.expansionDraft.settingsLocked, {
						link: <GodModeLink />,
					})}
				</Text>
			) : null}
		</Stack>
	</Panel>
);

const Setup = ({ props }: { props: Props }) => {
	const state = useExpansionDraftState(props);
	const numTeamsByDid = getNumTeamsByDid([
		...props.activeTeamDids,
		...state.teams.map((t) => Number.parseInt(t.did)),
	]);
	const blocked = state.teams.some(
		(t) => godModeWarningsOf(t, props, state.godMode).length > 0,
	);
	return (
		<Page>
			<PageHeader
				title={copy.expansionDraft.title}
				meta={copy.expansionDraft.intro}
				actions={
					<Button
						variant="primary"
						disabled={state.busy || state.teams.length === 0 || blocked}
						onClick={() => void state.advance()}
					>
						{copy.expansionDraft.advance}
					</Button>
				}
			/>
			<Grid>
				{state.teams.map((team, i) => (
					<TeamPanel
						key={i}
						index={i}
						team={team}
						props={props}
						numTeamsByDid={numTeamsByDid}
						multiTeamMode={state.multiTeamMode}
						godMode={state.godMode}
						edit={(j, field, value) => void state.edit(j, field, value)}
						toggleControl={(j, checked) => void state.toggleControl(j, checked)}
						remove={(j) => void state.remove(j)}
					/>
				))}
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
