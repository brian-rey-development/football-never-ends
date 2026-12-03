import g from "../util/g.ts";
import type { GameAttributesLeague } from "../../common/types/gameAttributes.ts";
import goatFormula from "../util/goatFormula.ts";
import { defaultTragicDeaths } from "../util/defaultTragicDeaths.ts";
import { defaultInjuries } from "../util/defaultInjuries.ts";
import { defineView } from "../util/defineView.ts";
import { gameAttributeKeys } from "../../common/gameAttributeKeys.ts";
import {
	type GameAttributeKey,
	type NewLeagueSettings,
	type Settings,
} from "../../common/settingsTypes.ts";

// getGameAttribute returns the current value of a game attribute, either in an existing league or the default for a new league
export const getSettingsFromGameAttributes = (
	getGameAttribute: <T extends keyof GameAttributesLeague>(
		key: T,
	) => GameAttributesLeague[T],
): NewLeagueSettings => {
	const settings = {} as Pick<GameAttributesLeague, GameAttributeKey>;
	for (const key of gameAttributeKeys) {
		(settings as Record<GameAttributeKey, unknown>)[key] =
			getGameAttribute(key);
	}

	return {
		...settings,
		repeatSeason: getGameAttribute("repeatSeason")?.type ?? "disabled",
		injuries: getGameAttribute("injuries") ?? defaultInjuries,
		tragicDeaths: getGameAttribute("tragicDeaths") ?? defaultTragicDeaths,
		goatFormula: getGameAttribute("goatFormula") ?? goatFormula.DEFAULT_FORMULA,
		goatSeasonFormula:
			getGameAttribute("goatSeasonFormula") ??
			goatFormula.DEFAULT_FORMULA_SEASON,
		noStartingInjuries: false,
		randomization: "none",
		giveMeWorstRoster: false,
	};
};

export const getInitialSettings = (): Settings => {
	return {
		...getSettingsFromGameAttributes((key) => g.get(key)),
		confs: g.get("confs"),
		numActiveTeams: g.get("numActiveTeams"),
	};
};

export default defineView({
	id: "settings",
	load: ({ updateEvents }) => {
		if (updateEvents.has("firstRun") || updateEvents.has("gameAttributes")) {
			return {
				initialSettings: getInitialSettings(),
			};
		}
	},
});
