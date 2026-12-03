import { M, type MetricDef } from "@fne/football";
import type { CollegeTeam } from "@fne/college";
import { fieldGoals } from "@fne/college";
import type { SeasonFacts } from "../../core/college/index.ts";
import { valueOf } from "../footballAnalytics/teamMetrics.ts";
import { type Stats, type StatPair, type LeaderRow } from "./types.ts";

const FORMER_PLAYER = "Former player";

const FIRST_DIGITS = 1;

export type StatSpec = { unit: string; of: (stats: Stats) => number };

const stat = (key: string, unit: string): StatSpec => ({
	unit,
	of: (stats) => stats[key] ?? 0,
});

const TACKLES: StatSpec = {
	unit: "tkl",
	of: (stats) => (stats.defTckSolo ?? 0) + (stats.defTckAst ?? 0),
};

const PUNT_AVERAGE: StatSpec = {
	unit: "avg",
	of: (stats) => (stats.pnt ? (stats.pntYds ?? 0) / stats.pnt : 0),
};

const PASSING = [
	stat("pssYds", "yds"),
	stat("pssTD", "TD"),
	stat("pssInt", "int"),
];

const RUSHING = [
	stat("rus", "car"),
	stat("rusYds", "yds"),
	stat("rusTD", "TD"),
];

const RECEIVING = [
	stat("rec", "rec"),
	stat("recYds", "yds"),
	stat("recTD", "TD"),
];

const FRONT_SEVEN = [
	TACKLES,
	stat("defTckLoss", "TFL"),
	stat("defSk", "sacks"),
];

const SECONDARY = [TACKLES, stat("defInt", "int"), stat("defPssDef", "PD")];

export const LINE_BY_POSITION: Record<string, StatSpec[]> = {
	QB: PASSING,
	RB: RUSHING,
	WR: RECEIVING,
	TE: RECEIVING,
	OL: [],
	DL: FRONT_SEVEN,
	LB: FRONT_SEVEN,
	CB: SECONDARY,
	S: SECONDARY,
	K: [
		{ unit: "FG", of: (stats) => fieldGoals(stats).made },
		{ unit: "FGA", of: (stats) => fieldGoals(stats).tried },
		stat("xp", "XP"),
	],
	P: [stat("pnt", "punts"), stat("pntYds", "yds"), PUNT_AVERAGE],
};

const EPA_DIGITS = 2;

type Advanced = { def: MetricDef; plays: string; unit: string };

const EPA_PASSING: Advanced = {
	def: M.epaPerDropback,
	plays: "drb",
	unit: "per dropback",
};

const EPA_RUSHING: Advanced = {
	def: M.epaPerRun,
	plays: "rusPly",
	unit: "per carry",
};

const EPA_RECEIVING: Advanced = {
	def: M.epaPerTarget,
	plays: "tgtTrk",
	unit: "per target",
};

const advancedOf = (
	advanced: Advanced | undefined,
	stats: Stats,
): StatPair | undefined =>
	advanced && (stats[advanced.plays] ?? 0) > 0
		? {
				value: valueOf(advanced.def, stats).toFixed(EPA_DIGITS),
				unit: advanced.unit,
			}
		: undefined;

const LEADER_CATEGORIES: {
	category: string;
	rank: StatSpec;
	line: StatSpec[];
	advanced?: Advanced;
}[] = [
	{
		category: "Passing",
		rank: stat("pssYds", "yds"),
		line: PASSING,
		advanced: EPA_PASSING,
	},
	{
		category: "Rushing",
		rank: stat("rusYds", "yds"),
		line: RUSHING,
		advanced: EPA_RUSHING,
	},
	{
		category: "Receiving",
		rank: stat("recYds", "yds"),
		line: RECEIVING,
		advanced: EPA_RECEIVING,
	},
	{ category: "Tackles", rank: TACKLES, line: FRONT_SEVEN },
	{
		category: "Sacks",
		rank: stat("defSk", "sacks"),
		line: [TACKLES, stat("defSk", "sacks"), stat("defTckLoss", "TFL")],
	},
	{ category: "Interceptions", rank: stat("defInt", "int"), line: SECONDARY },
];

const formatStat = (value: number) =>
	Number.isInteger(value)
		? value.toLocaleString("en-US")
		: value.toFixed(FIRST_DIGITS);

export const lineOf = (specs: StatSpec[], stats: Stats): StatPair[] =>
	specs.map((spec) => ({ value: formatStat(spec.of(stats)), unit: spec.unit }));

const bestPlayer = (team: CollegeTeam, facts: SeasonFacts, rank: StatSpec) => {
	let best: { pid: number; stats: Stats; value: number } | undefined;
	for (const [pid, player] of facts.players) {
		const value = rank.of(player.stats);
		const beats =
			!best || value > best.value || (value === best.value && pid < best.pid);
		if (player.ctid === team.ctid && value > 0 && beats) {
			best = { pid, stats: player.stats, value };
		}
	}
	return best;
};

export const shapeLeaders = (
	team: CollegeTeam,
	facts: SeasonFacts | undefined,
	names: ReadonlyMap<number, string>,
): LeaderRow[] =>
	LEADER_CATEGORIES.map(({ category, rank, line, advanced }) => {
		const best = facts && bestPlayer(team, facts, rank);
		const figure = best && advancedOf(advanced, best.stats);
		return {
			category,
			leader: best && {
				pid: best.pid,
				name: names.get(best.pid) ?? FORMER_PLAYER,
				line: lineOf(line, best.stats),
				...(figure ? { advanced: figure } : {}),
			},
		};
	});
