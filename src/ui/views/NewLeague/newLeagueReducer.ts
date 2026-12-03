import fastDeepEqual from "fast-deep-equal";
import { DEFAULT_CONFS, DEFAULT_DIVS } from "../../../common/nflDefaults.ts";
import { helpers } from "../../util/helpers.ts";
import type { Div, Conf } from "../../../common/types/gameAttributes.ts";
import type { NonEmptyArray } from "@fne/kernel";
import type { NewLeagueTeam } from "../../../common/newLeagueTypes.ts";
import type { BasicInfo } from "../../../common/leagueFileTypes.ts";
import type {
	NewLeagueSettings,
	Settings,
} from "../../../common/settingsTypes.ts";
import { unwrapGameAttribute } from "../../../common/unwrapGameAttribute.ts";
import { getSettingsFromGameAttributes } from "./getSettingsFromGameAttributes.ts";
import type { GmDraft } from "./GmFields.tsx";
import {
	getNewTid,
	getTeamRegionName,
	teamsDefault,
} from "./newLeagueTeams.ts";

export type State = {
	creating: boolean;
	name: string;

	// Many of the settings below only apply to some of these "customize" types, but store them all in the root of one big object so that switching between them remembers state.
	customize: "default" | "custom-rosters" | "custom-url";

	// Why keep difficulty here, rather than just using settings.difficulty? Because then it won't get reset every time settings change (new league file, etc).
	difficulty: number;

	// The user's GM, kept apart from settings like difficulty so it survives a new league source or a settings reset
	gm: GmDraft;

	// No "keys" in BasicInfo because we don't use it for anything, so why fake it for situations it doesn't exist
	basicInfo: Omit<BasicInfo, "keys"> | undefined;
	file: File | undefined;
	url: string | undefined;
	loadingLeagueFile: boolean;
	teams: NewLeagueTeam[];
	confs: NonEmptyArray<Conf>;
	divs: NonEmptyArray<Div>;
	tid: number;
	allKeys: string[];
	keptKeys: string[];
	settings: NewLeagueSettings;

	// Settings the user changed in the Edit settings screen. These are kept separate from settings, which come from the league source (defaults, league file, etc.) and get replaced whenever that changes. The overrides are applied on top of whatever the source provides.
	settingsOverrides: Partial<NewLeagueSettings>;

	// League file URL from the page's URL hash, to prefill and load. Cleared once the user changes customize, so it doesn't get loaded again.
	initialURL: string | undefined;
};

export type Action =
	| {
			type: "submit";
	  }
	| {
			type: "error";
	  }
	| {
			type: "clearLeagueFile";
			defaultSettings: State["settings"];
	  }
	| {
			type: "setCustomize";
			customize: State["customize"];
	  }
	| {
			type: "setSettings";
			settings: Settings;
	  }
	| {
			type: "resetCustomizedSettings";
	  }
	| {
			type: "setDifficulty";
			difficulty: string;
	  }
	| {
			type: "setGm";
			gm: Partial<GmDraft>;
	  }
	| {
			type: "setKeptKeys";
			keptKeys: string[];
	  }
	| {
			type: "setName";
			name: string;
	  }
	| {
			type: "setTeams";
			teams: NewLeagueTeam[];
			confs: NonEmptyArray<Conf>;
			divs: NonEmptyArray<Div>;
	  }
	| {
			type: "setTid";
			tid: number;
	  }
	| {
			type: "loadingLeagueFile";
	  }
	| {
			type: "newLeagueFile";
			importing: boolean;
			basicInfo: BasicInfo;
			file: File | undefined;
			url: string | undefined;
			teams: NewLeagueTeam[];
			defaultSettings: State["settings"];
	  };

type ActionOf<T extends Action["type"]> = Extract<Action, { type: T }>;

export const initKeptKeys = ({
	newAllKeys,
	oldKeptKeys,
	oldAllKeys,
}: {
	newAllKeys: string[];
	oldKeptKeys?: string[];
	oldAllKeys?: string[];
}) => {
	const allKeys = newAllKeys.filter(
		(key) => key !== "version" && key !== "meta",
	);

	let keptKeys;
	if (!oldKeptKeys || !oldAllKeys) {
		keptKeys = allKeys;
	} else {
		// If any were unchecked before, keep them unchecked now
		keptKeys = allKeys.filter((key) => {
			if (!oldAllKeys.includes(key)) {
				return true;
			}

			return oldKeptKeys.includes(key);
		});
	}

	return {
		allKeys,
		keptKeys,
	};
};

// The settings from the league source, with anything the user customized on top
export const getEffectiveSettings = (
	state: Pick<State, "settings" | "settingsOverrides">,
): NewLeagueSettings => ({
	...state.settings,
	...state.settingsOverrides,
});

// Customized settings that actually differ from what the league source provides
export const getCustomizedSettingKeys = (
	state: Pick<State, "settings" | "settingsOverrides">,
) => {
	return helpers
		.keys(state.settingsOverrides)
		.filter(
			(key) =>
				!fastDeepEqual(state.settingsOverrides[key], state.settings[key]),
		);
};

const clearLeagueFile = (
	state: State,
	action: ActionOf<"clearLeagueFile">,
): State => ({
	...state,
	basicInfo: undefined,
	file: undefined,
	url: undefined,
	loadingLeagueFile: false,
	allKeys: [],
	keptKeys: [],
	settings: action.defaultSettings,
	teams: teamsDefault,
	tid: getNewTid(getTeamRegionName(state.teams, state.tid), teamsDefault),
});

const setCustomize = (
	state: State,
	action: ActionOf<"setCustomize">,
): State => {
	const allKeys = action.customize === "default" ? [] : state.allKeys;
	return {
		...state,
		customize: action.customize,
		allKeys,
		initialURL: undefined,
	};
};

const setSettings = (state: State, action: ActionOf<"setSettings">): State => {
	const { settings: newSettings } = action;

	// Only remember what the user actually changed, so everything else keeps following the league source
	const currentSettings = getEffectiveSettings(state);
	const settingsOverrides = { ...state.settingsOverrides };
	for (const key of helpers.keys(state.settings)) {
		// Difficulty is stored separately in state, and the form leaves out settings that are hidden for this type of league
		if (key === "difficulty" || !Object.hasOwn(newSettings, key)) {
			continue;
		}

		if (!fastDeepEqual(newSettings[key], currentSettings[key])) {
			Object.assign(settingsOverrides, { [key]: newSettings[key] });
		}
	}

	return {
		...state,
		settingsOverrides,
		difficulty: newSettings.difficulty,
	};
};

const setTeams = (state: State, action: ActionOf<"setTeams">): State => {
	const prevTeamRegionName = getTeamRegionName(state.teams, state.tid);

	return {
		...state,
		confs: action.confs,
		divs: action.divs,
		teams: action.teams,
		tid: getNewTid(prevTeamRegionName, action.teams),
	};
};

const setTid = (state: State, action: ActionOf<"setTid">): State => {
	const t = state.teams.find((t) => t.tid === action.tid);
	const tid = t ? t.tid : state.teams.length > 0 ? state.teams[0]!.tid : 0;

	return {
		...state,
		tid,
	};
};

const getConfsDivs = (gameAttributes: BasicInfo["gameAttributes"]) => {
	let confs = DEFAULT_CONFS;
	let divs = DEFAULT_DIVS;

	if (gameAttributes) {
		if (gameAttributes.confs) {
			confs = unwrapGameAttribute(gameAttributes, "confs");
		}
		if (gameAttributes.divs) {
			divs = unwrapGameAttribute(gameAttributes, "divs");
		}
	}

	return { confs, divs };
};

const newLeagueFile = (
	state: State,
	action: ActionOf<"newLeagueFile">,
): State => {
	const prevTeamRegionName = getTeamRegionName(state.teams, state.tid);

	const { allKeys, keptKeys } = initKeptKeys({
		newAllKeys: Array.from(action.basicInfo.keys),
		oldKeptKeys: state.keptKeys,
		oldAllKeys: state.allKeys,
	});

	const { confs, divs } = getConfsDivs(action.basicInfo.gameAttributes);

	const newSettings = getSettingsFromGameAttributes(
		action.basicInfo.gameAttributes,
		action.defaultSettings,
	);

	const updatedState: State = {
		...state,
		loadingLeagueFile: false,
		basicInfo: action.basicInfo,
		file: action.file,
		url: action.url,
		allKeys,
		keptKeys,
		confs,
		divs,
		teams: action.teams.filter((t) => !t.disabled),
		tid: getNewTid(prevTeamRegionName, action.teams),
		settings: newSettings,
	};

	// Update name only if we're creating a new league (not importing) and it's a meaningful name (not default League N)
	if (
		action.basicInfo.name &&
		!action.importing &&
		!action.basicInfo.name.match(/^League \d+$/)
	) {
		updatedState.name = action.basicInfo.name;
	}

	return updatedState;
};

const setDifficulty = (
	state: State,
	action: ActionOf<"setDifficulty">,
): State => ({
	...state,
	difficulty: helpers.localeParseFloat(action.difficulty),
});

export const reducer = (state: State, action: Action): State => {
	switch (action.type) {
		case "submit":
			return { ...state, creating: true };

		case "error":
			return { ...state, creating: false };

		case "clearLeagueFile":
			return clearLeagueFile(state, action);

		case "setCustomize":
			return setCustomize(state, action);

		case "setSettings":
			return setSettings(state, action);

		case "resetCustomizedSettings":
			// Difficulty is not included, it has its own control on the main screen
			return { ...state, settingsOverrides: {} };

		case "setDifficulty":
			return setDifficulty(state, action);

		case "setGm":
			return { ...state, gm: { ...state.gm, ...action.gm } };

		case "setKeptKeys":
			return { ...state, keptKeys: action.keptKeys };

		case "setName":
			return { ...state, name: action.name };

		case "setTeams":
			return setTeams(state, action);

		case "setTid":
			return setTid(state, action);

		case "loadingLeagueFile":
			return { ...state, loadingLeagueFile: true };

		case "newLeagueFile":
			return newLeagueFile(state, action);

		default:
			throw new Error();
	}
};
