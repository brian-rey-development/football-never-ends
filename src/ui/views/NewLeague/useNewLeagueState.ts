import { useId, useReducer, useState } from "react";
import type { View } from "@fne/contract";
import { copy } from "../../copy.ts";
import { settings as settingsInfo } from "../Settings/settings.tsx";
import type { Screen } from "./animation.ts";
import { createInitialState } from "./createInitialState.ts";
import { createLeague } from "./createLeague.ts";
import {
	getCustomizedSettingKeys,
	getEffectiveSettings,
	reducer,
	type State,
} from "./newLeagueReducer.ts";
import { teamsDefault } from "./newLeagueTeams.ts";

const getTitle = (props: View<"newLeague">, importing: boolean) => {
	if (importing) {
		return copy.newLeague.importTitle;
	}
	if (props.type === "custom") {
		return copy.newLeague.newTitle;
	}
	return copy.newLeague.randomTitle;
};

const getPageTitle = (title: string, currentScreen: Screen) => {
	if (currentScreen === "teams") {
		return copy.newLeague.editTeams;
	}
	if (currentScreen === "settings") {
		return copy.newLeague.editSettings;
	}
	return title;
};

const isWaitingForLeagueFile = (state: State) =>
	(state.customize === "custom-rosters" || state.customize === "custom-url") &&
	((state.file === undefined && state.url === undefined) ||
		state.loadingLeagueFile);

const deriveView = (state: State) => {
	const customizedSettingNames = getCustomizedSettingKeys(state).map(
		(key) => settingsInfo.find((setting) => setting.key === key)?.name ?? key,
	);

	const keptKeysIsAvailable = state.allKeys.length > 0;
	const displayedTeams =
		!keptKeysIsAvailable || state.keptKeys.includes("teams")
			? state.teams
			: teamsDefault;

	const disableWhileLoadingLeagueFile = isWaitingForLeagueFile(state);

	return {
		effectiveSettings: getEffectiveSettings(state),
		customizedSettingNames,
		displayedTeams,
		disableWhileLoadingLeagueFile,
		showLoadingIndicator:
			disableWhileLoadingLeagueFile && state.loadingLeagueFile,
	};
};

export const useNewLeagueState = (props: View<"newLeague">) => {
	const [startingSeason, setStartingSeason] = useState(
		String(new Date().getFullYear()),
	);
	const [currentScreen, setCurrentScreen] = useState<Screen>("default");
	const leagueCreationID = useId();
	const importing = props.lid !== undefined;
	const [state, dispatch] = useReducer(reducer, props, createInitialState);

	const title = getTitle(props, importing);
	const view = deriveView(state);

	const create = (settingsOverride?: State["settings"]) =>
		createLeague(
			{
				props,
				state,
				dispatch,
				title,
				startingSeason,
				leagueCreationID,
				...view,
			},
			settingsOverride,
		);

	const createLeagueText = importing
		? copy.newLeague.importLeague
		: copy.newLeague.createLeague;

	return {
		props,
		state,
		dispatch,
		currentScreen,
		setCurrentScreen,
		startingSeason,
		setStartingSeason,
		importing,
		createLeagueText,
		leagueCreationID,
		create,
		pageTitle: getPageTitle(title, currentScreen),
		...view,
	};
};

export type NewLeagueState = ReturnType<typeof useNewLeagueState>;
