import type { View } from "@fne/contract";
import { getField, groupByUnique } from "../../../common/utils.ts";
import { getCols } from "../../util/getCols.ts";
import { helpers } from "../../util/helpers.ts";
import type { StatChoice } from "../PlayerGraphs/AxisRow.tsx";
import type { TooltipData } from "../PlayerGraphs/ScatterPlot.tsx";
import { teamGraphsCols } from "./columns.ts";
import type { PlotAxis } from "../../components/leagueTable/plotted.tsx";

const suffixes = {
	Home: "Home",
	Away: "Away",
	Conf: "Conference",
	Div: "Division",
};

const addPrefixForStat = (statType: string, stat: string) => {
	if (statType === "standings") {
		const overrides: Record<string, string> = {
			otl: "OTL",
			won: "W",
			lost: "L",
			tied: "T",
			winp: "Win%",
			pts: "PTS",
			ptsPct: "PTS%",
		};

		for (const suffix of Object.keys(suffixes)) {
			if (stat.endsWith(suffix)) {
				const statNoSuffix = stat.replace(suffix, "");
				return overrides[statNoSuffix] ?? statNoSuffix;
			}
		}

		return overrides[stat] ?? stat;
	}

	if (statType === "powerRankings") {
		const overrides: Record<string, string> = {
			avgAge: "AvgAge",
			rank: "#",
			ovr: "Team Rating",
			ovrCurrent: "Team Rating (With Injuries)",
		};

		const override = overrides[stat];
		if (override !== undefined) {
			return override;
		}

		if (stat.startsWith("rank_") || stat.startsWith("rankCurrent_")) {
			const type = stat.split("_")[1];
			const prefix = "pos";
			return `${prefix}:${type}`;
		}

		return stat;
	}

	if (statType === "finances") {
		const overrides: Record<string, string> = {
			att: "Avg Attendance",
			ticketPrice: "Ticket Price",
			revenue: "Revenue",
			profit: "Profit",
			cash: "Cash",
			pop: "Pop",
			payrollOrSalaryPaid: "Payroll",
			scoutingLevel: "Scouting",
			coachingLevel: "Coaching",
			healthLevel: "Health",
			facilitiesLevel: "Facilities",
		};

		return overrides[stat] ?? stat;
	}

	if (stat.startsWith("opp")) {
		return `stat:${stat.charAt(3).toLowerCase()}${stat.slice(4)}`;
	}

	return `stat:${stat.endsWith("Max") ? stat.replace("Max", "") : stat}`;
};

const getStatsWithLabels = (
	stats: string[],
	statType: string,
	prefixOpp: boolean,
) => {
	return getCols(
		stats.map((stat) => addPrefixForStat(statType, stat)),
		{},
		teamGraphsCols,
	).map((col, i) => {
		const stat = stats[i]!;

		if (prefixOpp && stat.startsWith("opp")) {
			col.title = `opp${col.title}`;
			if (col.desc) {
				col.desc = `Opponent ${col.desc}`;
			}
		}

		if (stat === "rank") {
			col.title = "Rank";
		} else if (stat.startsWith("rank_")) {
			col.title += " Rank";
			delete col.desc;
		} else if (stat.startsWith("rankCurrent_")) {
			col.title += " Rank (With Injuries)";
			delete col.desc;
		}

		for (const [suffix, long] of Object.entries(suffixes)) {
			if (stat.endsWith(suffix)) {
				col.title += suffix;
				if (col.desc) {
					col.desc = `${long} ${col.desc}`;
				}
			}
		}

		return col;
	});
};

// The stat name is picked from a list that depends on the stat type, so the team has a number at that path
export type ViewProps = View<"teamGraphs">;

const getStatFromTeam = (
	t: ViewProps["teamsX"][number],
	stat: string,
	statType: string,
): number => {
	const read = (...path: string[]) => {
		let value: unknown = t;
		for (const part of path) {
			value = getField(value as object, part);
		}
		return value as number;
	};

	if (statType === "finances") {
		if (stat.endsWith("Level")) {
			const key = stat.replace("Level", "");
			return read("seasonAttrs", "expenseLevels", key);
		}
	}

	if (statType === "standings" || statType === "finances") {
		return read("seasonAttrs", stat) ?? 0;
	}

	if (statType === "powerRankings") {
		const other = stat.startsWith("rank_");
		const otherCurrent = stat.startsWith("rankCurrent_");
		if (other || otherCurrent) {
			const type = stat.split("_")[1]!;
			return read("powerRankings", other ? "other" : "otherCurrent", type);
		}

		return read("powerRankings", stat);
	}

	return read("stats", stat);
};

export const getFormattedStat = (
	value: number,
	stat: string,
	statType: string,
) => {
	if (statType === "standings") {
		if (stat === "winp" || stat === "ptsPct") {
			return helpers.roundWinp(value);
		} else {
			return Math.round(value);
		}
	}

	if (statType === "finances") {
		switch (stat) {
			case "pop":
				return `${value.toFixed(1)}M`;
			case "att":
				return helpers.numberWithCommas(Math.round(value));
			case "revenue":
				return helpers.formatCurrency(value, "M");
			case "profit":
				return helpers.formatCurrency(value, "M");
			case "cash":
				return helpers.formatCurrency(value, "M");
			case "payrollOrSalaryPaid":
				return helpers.formatCurrency(value, "M");
			case "scoutingLevel":
				return value;
			case "coachingLevel":
				return value;
			case "healthLevel":
				return value;
			case "facilitiesLevel":
				return value;
			default:
				throw new Error("Unknown stat");
		}
	}

	if (statType === "powerRankings") {
		if (stat !== "avgAge") {
			return Math.round(value);
		}
	}

	return helpers.roundStat(value, stat, statType === "totals");
};

export const statChoices = (stats: string[], statType: string): StatChoice[] =>
	getStatsWithLabels(stats, statType, false).map((col, i) => ({
		title: col.title,
		desc: col.desc,
		stat: stats[i]!,
	}));

// A rank of 1 is the best, so these axes run backwards
export const isRankStat = (stat: string, statType: string) =>
	statType === "powerRankings" && stat.startsWith("rank");

type Team = ViewProps["teamsX"][number];

export const plottedTeams = <T extends Team>({
	teams,
	stat,
	statType,
}: {
	teams: [T[], T[]];
	stat: [string, string];
	statType: [string, string];
}) => {
	const teamsYByTid = groupByUnique(teams[1], "tid");
	return teams[0].flatMap((t): TooltipData<T>[] => {
		const t2 = teamsYByTid[t.tid];
		return t2
			? [
					{
						x: getStatFromTeam(t, stat[0], statType[0]),
						y: getStatFromTeam(t2, stat[1], statType[1]),
						row: t,
					},
				]
			: [];
	});
};

export const plotAxis = (
	stat: string,
	statType: string,
): PlotAxis<ViewProps["teamsX"][number]> => {
	const col = getStatsWithLabels([stat], statType, true)[0]!;
	return {
		title: col.title,
		desc: col.desc,
		lowFirst: col.sortSequence?.[0] === "asc" || isRankStat(stat, statType),
		format: (value) => getFormattedStat(value, stat, statType),
	};
};
