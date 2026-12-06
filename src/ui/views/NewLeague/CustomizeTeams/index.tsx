import type { Conf, Div } from "../../../../common/types/gameAttributes.ts";
import type { NonEmptyArray } from "@fne/kernel";
import type { View } from "@fne/contract";
import { Panel, Stack } from "@fne/ui";
import { copy } from "../../../copy.ts";
import UpsertTeamModal from "../UpsertTeamModal.tsx";
import RandomizeTeamsModal from "../RandomizeTeamsModal.tsx";
import type { NewLeagueTeamWithoutRank } from "../../../../common/newLeagueTypes.ts";
import type { ConfsDivsTeams } from "./confsDivsTeams.ts";
import { Conferences } from "./Conferences.tsx";
import { FooterButtons } from "./FooterButtons.tsx";
import { useCustomizeTeamsState } from "./useCustomizeTeamsState.ts";

type CustomizeTeamsState = ReturnType<typeof useCustomizeTeamsState>;

const TeamModal = ({
	state,
	godModeLimits,
	realTeamInfo,
}: {
	state: CustomizeTeamsState;
} & Pick<View<"newLeague">, "godModeLimits" | "realTeamInfo">) => {
	const { confs, divs, teams, dispatch, addEditTeamInfo, setAddEditTeamInfo } =
		state;

	return (
		<UpsertTeamModal
			key={
				// key needs to distinguish anything that needs to trigger a new controlledTeam
				JSON.stringify([
					addEditTeamInfo.type,
					addEditTeamInfo.type === "edit"
						? addEditTeamInfo.tidEdit
						: addEditTeamInfo.addType,
				])
			}
			addEditTeamInfo={addEditTeamInfo}
			setAddEditTeamInfo={setAddEditTeamInfo}
			// These are like Conf[] here rather than NonEmptyArray<Conf> because they can all be deleted, but the button to show UpsertTeamModal is only displayed if there is at least one div+conf so this is fine.
			confs={confs as NonEmptyArray<Conf>}
			divs={divs as NonEmptyArray<Div>}
			teams={teams}
			onSave={(t: NewLeagueTeamWithoutRank) => {
				if (t.tid === -1) {
					dispatch({ type: "addTeam", t });
				} else {
					dispatch({ type: "editTeam", t });
				}
				setAddEditTeamInfo({ ...addEditTeamInfo, type: "none" });
			}}
			onCancel={() => {
				setAddEditTeamInfo({ ...addEditTeamInfo, type: "none" });
			}}
			godModeLimits={godModeLimits}
			realTeamInfo={realTeamInfo}
		/>
	);
};

const FooterAndRandomize = ({
	state,
	onCancel,
	onSave,
}: {
	state: CustomizeTeamsState;
	onCancel: () => void;
	onSave: () => void;
}) => (
	<>
		<FooterButtons
			modalOpen={state.randomizingState === "modal"}
			resetClear={state.resetClear}
			resetDefault={state.resetDefault}
			onRandomize={() => {
				state.setRandomizingState("modal");
			}}
			onCancel={onCancel}
			onSave={onSave}
			abbrevsUsedMultipleTimes={state.abbrevsUsedMultipleTimes}
			teamCount={state.teams.length}
			confCount={state.confs.length}
		/>

		<RandomizeTeamsModal
			onCancel={() => {
				state.setRandomizingState(undefined);
			}}
			onRandomize={state.randomize}
			show={state.randomizingState === "modal"}
		/>
	</>
);

const CustomizeTeams = ({
	onCancel,
	onSave,
	initialConfs,
	initialDivs,
	initialTeams,
	getDefaultConfsDivsTeams,
	godModeLimits,
	realTeamInfo,
}: {
	onCancel: () => void;
	onSave: (obj: ConfsDivsTeams) => void;
	initialConfs: Conf[];
	initialDivs: Div[];
	initialTeams: NewLeagueTeamWithoutRank[];
	getDefaultConfsDivsTeams: () => ConfsDivsTeams;
} & Pick<View<"newLeague">, "godModeLimits" | "realTeamInfo">) => {
	const state = useCustomizeTeamsState({
		initial: { confs: initialConfs, divs: initialDivs, teams: initialTeams },
		getDefaultConfsDivsTeams,
	});
	const { confs, divs, teams } = state;

	return (
		<Stack gap="md">
			<Panel title={copy.manageConfs.title}>
				<Conferences allowDeleteTeams {...state} />
			</Panel>

			<FooterAndRandomize
				state={state}
				onCancel={onCancel}
				onSave={() => {
					onSave({ confs, divs, teams });
				}}
			/>

			<TeamModal
				state={state}
				godModeLimits={godModeLimits}
				realTeamInfo={realTeamInfo}
			/>
		</Stack>
	);
};

export default CustomizeTeams;
