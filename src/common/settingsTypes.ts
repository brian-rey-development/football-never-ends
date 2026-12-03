import type {
	GameAttributesLeague,
	InjuriesSetting,
	TragicDeaths,
} from "./types/gameAttributes.ts";
import type { gameAttributeKeys } from "./gameAttributeKeys.ts";

export type GameAttributeKey = (typeof gameAttributeKeys)[number];

export type NewLeagueSettings = Pick<GameAttributesLeague, GameAttributeKey> & {
	repeatSeason:
		| NonNullable<GameAttributesLeague["repeatSeason"]>["type"]
		| "disabled";
	injuries: InjuriesSetting;
	tragicDeaths: TragicDeaths;
	goatFormula: string;
	goatSeasonFormula: string;

	// Not game attributes, these only affect how a new league is created
	noStartingInjuries: boolean;
	randomization: "none" | "shuffle";
	giveMeWorstRoster: boolean;
};

export type Settings = NewLeagueSettings & {
	confs: GameAttributesLeague["confs"];

	// undefined in DefaultNewLeagueSettings - then it is not possible to validate some settings that depend on it
	numActiveTeams: number | undefined;
};
