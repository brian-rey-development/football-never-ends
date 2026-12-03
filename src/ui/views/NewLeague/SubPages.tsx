import type { Conf, Div } from "../../../common/types/gameAttributes.ts";
import type { NonEmptyArray } from "@fne/kernel";
import { DEFAULT_CONFS, DEFAULT_DIVS } from "../../../common/nflDefaults.ts";
import { helpers } from "../../util/helpers.ts";
import CustomizeSettings from "./CustomizeSettings.tsx";
import CustomizeTeams from "./CustomizeTeams/index.tsx";
import { teamsDefault } from "./newLeagueTeams.ts";
import type { NewLeagueState } from "./useNewLeagueState.ts";

const getDefaultConfsDivsTeams = () => ({
	confs: DEFAULT_CONFS,
	divs: DEFAULT_DIVS,
	teams: teamsDefault,
});

export const TeamsSubPage = ({
	state,
	dispatch,
	setCurrentScreen,
	props,
}: Pick<
	NewLeagueState,
	"state" | "dispatch" | "setCurrentScreen" | "props"
>) => (
	<CustomizeTeams
		onCancel={() => {
			setCurrentScreen("default");
		}}
		onSave={({ confs, divs, teams }) => {
			dispatch({
				type: "setTeams",
				confs: confs as NonEmptyArray<Conf>,
				divs: divs as NonEmptyArray<Div>,
				teams: helpers.addPopRank(teams),
			});
			setCurrentScreen("default");
		}}
		initialConfs={state.confs}
		initialDivs={state.divs}
		initialTeams={state.teams}
		getDefaultConfsDivsTeams={getDefaultConfsDivsTeams}
		godModeLimits={props.godModeLimits}
		realTeamInfo={props.realTeamInfo}
	/>
);

export const SettingsSubPage = ({
	state,
	dispatch,
	setCurrentScreen,
	effectiveSettings,
	displayedTeams,
	createLeagueText,
	create,
}: Pick<
	NewLeagueState,
	| "state"
	| "dispatch"
	| "setCurrentScreen"
	| "effectiveSettings"
	| "displayedTeams"
	| "createLeagueText"
	| "create"
>) => (
	<CustomizeSettings
		onBack={(settings) => {
			dispatch({ type: "setSettings", settings });
			setCurrentScreen("default");
		}}
		onSave={create}
		initial={{
			...effectiveSettings,
			numActiveTeams: displayedTeams.length,
			difficulty: state.difficulty,
			confs: state.confs,
		}}
		saveText={createLeagueText}
		hasPlayers={state.keptKeys.includes("players")}
	/>
);
