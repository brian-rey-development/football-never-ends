import type { Player } from "../../../common/types/player.ts";
import type { OrderBySortParams } from "../../../common/utils.ts";
import type goatFormula from "../../util/goatFormula.ts";

export type Most = {
	value: number;

	// A ratings row whose estimated ovr is only shown, not ranked on. It is estimated for the players that made the list, then dropped, so it never reaches the view.
	ovrRow?: Player["ratings"][number];
	extra?: {
		// If this is set, it will specify the season to use for the "Best Season" section
		bestSeasonOverride?: number;

		season?: number;
		tid?: number;
	} & Record<string, unknown>;
};

export type PlayersAll = (Player & {
	most: Most;
})[];

export type ExtraCol = {
	key: string | [string, string] | [string, string, string];
	colName: string;
};

type GoatExtraProps = {
	customAwards: Record<string, string>;
	oldAwards: Record<string, string>;
	formula: string;
	simpleAwards: typeof goatFormula.SIMPLE_AWARD_VARIABLES;
	stats: typeof goatFormula.STAT_VARIABLES;
};

// What decides which players make a list and how they are ordered
export type MostQuery = {
	filter?: (p: Player) => boolean;
	getValue: (p: Player) => Most | Most[] | undefined;
	after?: (most: Most) => Promise<Most> | Most;
	sortParams?: OrderBySortParams<{ most: Most }>;
};

// A list of players plus the words and columns that go with it
export type MostSpec = MostQuery & {
	title: string;
	description?: string;
	extraCols: ExtraCol[];
	extraProps?: GoatExtraProps;
};

export type SpecBuilder = (
	arg: string | undefined,
) => MostSpec | Promise<MostSpec>;
