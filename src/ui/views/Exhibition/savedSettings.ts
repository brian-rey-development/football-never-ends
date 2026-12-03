import type { View } from "@fne/contract";
import type { ExhibitionTeam } from "../../../common/exhibitionTypes.ts";
import { safeLocalStorage } from "../../util/safeLocalStorage.ts";
import type {
	CachedSettings,
	CachedTeam,
	ExhibitionTeamAndSettings,
	GameAttributesInfo,
} from "./types.ts";

const CACHE_KEY = "lastExhibitionGame";

type DefaultState = Omit<CachedSettings, "teams"> & {
	teams: CachedSettings["teams"] | undefined;
};

const readCachedSettings = (): CachedSettings | undefined => {
	try {
		const json = safeLocalStorage.getItem(CACHE_KEY);
		if (json) {
			return JSON.parse(json) as CachedSettings;
		}
	} catch {}
};

export const loadDefaultState = (
	defaultSettings: View<"exhibition">["defaultSettings"],
): DefaultState => {
	const settings = readCachedSettings();

	if (settings) {
		// Add default, in case there is a new setting
		if (settings.gameAttributesInfo.type === "custom") {
			settings.gameAttributesInfo.custom = {
				...defaultSettings,
				...settings.gameAttributesInfo.custom,
			};
		}
		return settings;
	}

	return {
		gameAttributesInfo: {
			type: "t1",
		} as GameAttributesInfo,
		healInjuries: false,
		neutralSite: true,
		playoffIntensity: true,
		swapHomeAway: false,
		teams: undefined,
	};
};

type SavedFields = Omit<CachedSettings, "teams" | "swapHomeAway"> & {
	swapHomeAway: boolean;
};

export const saveSettings = (
	fields: SavedFields,
	teams: (ExhibitionTeamAndSettings | undefined)[],
) => {
	const toSave: CachedSettings = {
		...fields,
		swapHomeAway: fields.neutralSite ? undefined : fields.swapHomeAway,
		teams: teams.map((entry) => {
			if (!entry) {
				throw new Error("Missing entry");
			}

			return {
				type: "league",
				lid: entry.league.lid,
				season: entry.t.season,
				tid: entry.t.tid,
			};
		}) as [CachedTeam, CachedTeam],
	};
	safeLocalStorage.setItem(CACHE_KEY, JSON.stringify(toSave));
};

export const getSimTeams = (
	teams: (ExhibitionTeamAndSettings | undefined)[],
	reverse: boolean,
) => {
	const simTeams = teams.map((entry) => entry?.t) as [
		ExhibitionTeam,
		ExhibitionTeam,
	];

	if (reverse) {
		simTeams.reverse();
	}
	return simTeams;
};
