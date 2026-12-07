import type { View } from "@fne/contract";
import { addPrefixForStat } from "../../../common/advancedPlayerSearch.ts";
import { groupByUnique } from "../../../common/utils.ts";
import { getNumericStat } from "../../../common/statValue.ts";
import { getCols } from "../../util/getCols.ts";
import { helpers } from "../../util/helpers.ts";
import type { TooltipData } from "./ScatterPlot.tsx";
import type { StatChoice } from "./AxisRow.tsx";
import { copy } from "../../copy.ts";
import type { PlotAxis } from "../../components/leagueTable/plotted.tsx";

export type GraphPlayer = View<"playerGraphs">["playersX"][number];

const getStatsWithLabels = (stats: string[], statType: string) =>
	getCols(stats.map((stat) => addPrefixForStat(statType, stat)));

export const statChoices = (stats: string[], statType: string): StatChoice[] =>
	getStatsWithLabels(stats, statType).map((col, i) => ({
		title: col.title,
		desc: col.desc,
		stat: stats[i]!,
	}));

// undefined for non-numeric or missing values, like stats from before they were tracked
const getStatFromPlayer = (
	p: GraphPlayer,
	stat: string,
	statType: string,
): number | undefined => {
	if (statType === "ratings") {
		return getNumericStat(p.ratings?.[stat]);
	} else if (statType === "bio") {
		// Keep in sync with getStats("bio")
		if (stat === "age" || stat === "salary" || stat === "draftPosition") {
			return p[stat];
		}
		return 0;
	}

	const value = p.stats[stat];
	if (statType === "gameHighs" && Array.isArray(value)) {
		// Game highs are [value, gid] tuples
		return getNumericStat(value[0]);
	}
	return getNumericStat(value);
};

export const getFormattedStat = (
	value: number,
	stat: string,
	statType: string,
) => {
	if (statType === "bio") {
		if (stat === "salary") {
			return helpers.formatCurrency(value, "M");
		}
		if (stat === "draftPosition") {
			return helpers.ordinal(value);
		}
	}
	if (statType === "bio" || statType === "ratings") {
		return value;
	}
	return helpers.roundStat(value, stat, statType === "totals");
};

const playedEnough = (p: GraphPlayer | undefined, minGames: number) => {
	const gp = getNumericStat(p?.stats.gp);
	return gp === undefined || gp >= minGames;
};

// Players with both stats and enough games, since a missing value cannot be plotted and would break the axis ranges
export const plottedPlayers = ({
	players,
	stat,
	statType,
	minGames,
}: {
	players: [GraphPlayer[], GraphPlayer[]];
	stat: [string, string];
	statType: [string, string];
	minGames: number;
}) => {
	const playersYByPid = groupByUnique(players[1], "pid");
	return players[0].flatMap((p): TooltipData<GraphPlayer>[] => {
		const p2 = playersYByPid[p.pid];
		const x = getStatFromPlayer(p, stat[0], statType[0]);
		const y = p2 ? getStatFromPlayer(p2, stat[1], statType[1]) : undefined;
		const enough = playedEnough(p, minGames) && playedEnough(p2, minGames);
		return p2 && enough && x !== undefined && y !== undefined
			? [{ x, y, row: p }]
			: [];
	});
};

// A bio draft position of an undrafted player has no number to show
export const isUndrafted = (p: GraphPlayer, stat: string, statType: string) =>
	statType === "bio" && stat === "draftPosition" && p.draft.round === 0;

export const plotAxis = (
	stat: string,
	statType: string,
): PlotAxis<GraphPlayer> => {
	const col = getStatsWithLabels([stat], statType)[0]!;
	return {
		title: col.title,
		desc: col.desc,
		lowFirst: col.sortSequence?.[0] === "asc",
		format: (value, p) =>
			isUndrafted(p, stat, statType)
				? copy.playerGraphs.undrafted
				: getFormattedStat(value, stat, statType),
	};
};
