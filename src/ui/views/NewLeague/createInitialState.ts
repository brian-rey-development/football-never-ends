import { DEFAULT_CONFS, DEFAULT_DIVS } from "../../../common/nflDefaults.ts";
import { DIFFICULTY } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import { safeLocalStorage } from "../../util/safeLocalStorage.ts";
import { getHashOption } from "./getHashOption.ts";
import { EMPTY_GM } from "./GmFields.tsx";
import { getNewTid, teamsDefault } from "./newLeagueTeams.ts";
import { initKeptKeys, type State } from "./newLeagueReducer.ts";

const getInitialCustomize = (
	importing: boolean,
	initialURL: string | undefined,
): State["customize"] => {
	let customize: State["customize"] = "default";
	if (importing) {
		customize = "custom-rosters";
	}
	if (initialURL !== undefined) {
		customize = "custom-url";
	}
	return customize;
};

const getInitialSettings = (
	props: View<"newLeague">,
	hashOption: ReturnType<typeof getHashOption>,
) => {
	if (hashOption?.type === "gender") {
		return {
			...props.defaultSettings,
			gender: hashOption.gender,
		};
	}
	return props.defaultSettings;
};

const getInitialPrevTeamRegionName = () =>
	safeLocalStorage.getItem("prevTeamRegionName") ?? "";

export const createInitialState = (props: View<"newLeague">): State => {
	const importing = props.lid !== undefined;
	const hashOption = getHashOption();
	const initialURL =
		hashOption?.type === "url" && props.type === "custom" && !importing
			? hashOption.url
			: undefined;

	const customize = getInitialCustomize(importing, initialURL);

	const basicInfo = undefined;

	const teams = teamsDefault;

	const prevTeamRegionName = getInitialPrevTeamRegionName();

	const settings = getInitialSettings(props, hashOption);

	const { allKeys, keptKeys } = initKeptKeys({
		newAllKeys: [],
	});

	return {
		creating: false,
		customize,
		difficulty: props.difficulty ?? DIFFICULTY.Normal,
		gm: EMPTY_GM,
		name: props.name,
		basicInfo,
		file: undefined,
		url: undefined,
		loadingLeagueFile: false,
		teams: teamsDefault,
		confs: DEFAULT_CONFS,
		divs: DEFAULT_DIVS,
		tid: getNewTid(prevTeamRegionName, teams),
		allKeys,
		keptKeys,
		settings,
		settingsOverrides: {},
		initialURL,
	};
};
