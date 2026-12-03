import {
	type UnitRow,
	toAxis,
	stat,
	type MetricDef,
	type StatTotals,
} from "@fne/football";
import { rankAmong } from "./rank.ts";

export type TeamTotals = { tid: number; totals: StatTotals };

const s = stat;
const ratio = (num: number, den: number) => (den > 0 ? num / den : 0);
const plays = (t: StatTotals) => s(t, "drb") + s(t, "rusPly");
const OPP_PREFIX = "opp";

// Sacks and turnovers are counted in every game, while dropbacks and designed runs only since advanced tracking began. In a season upgraded midway, the counts are scaled to the tracked share of the games
const trackedShare = (t: StatTotals) => {
	const gp = s(t, "gp");
	return gp > 0 && t.advGp !== undefined ? t.advGp / gp : 1;
};

export const TEAM_METRIC = {
	epaPlay: {
		key: "epaPlay",
		label: "EPA per play",
		short: "EPA/Play",
		format: "dec2",
		value: (t) => ratio(s(t, "drbEpa") + s(t, "rusEpa"), plays(t)),
	},
	success: {
		key: "success",
		label: "Success rate",
		short: "Succ%",
		format: "pct",
		value: (t) => ratio(s(t, "drbSucc") + s(t, "rusSucc"), plays(t)),
	},
	epaDropback: {
		key: "epaDropback",
		label: "EPA per dropback",
		short: "EPA/DB",
		format: "dec2",
		value: (t) => ratio(s(t, "drbEpa"), s(t, "drb")),
	},
	epaRun: {
		key: "epaRun",
		label: "EPA per designed run",
		short: "EPA/Run",
		format: "dec2",
		value: (t) => ratio(s(t, "rusEpa"), s(t, "rusPly")),
	},
	explosive: {
		key: "explosive",
		label: "Explosive play rate",
		short: "Expl%",
		format: "pct",
		value: (t) => ratio(s(t, "pssExpl") + s(t, "rusExpl"), plays(t)),
	},
	cpoe: {
		key: "cpoe",
		label: "Completion percentage over expected",
		short: "CPOE",
		format: "pct",
		value: (t) => ratio(s(t, "pssCmpTrk") - s(t, "pssCmpExp"), s(t, "pssTrk")),
	},
	yacRec: {
		key: "yacRec",
		label: "Yards after catch per reception",
		short: "YAC/R",
		format: "dec1",
		value: (t) => ratio(s(t, "recYac"), s(t, "recTrk")),
	},
	sackRate: {
		key: "sackRate",
		label: "Sack rate",
		short: "Sk%",
		format: "pct",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "pssSk") * trackedShare(t), s(t, "drb")),
	},
	turnoverRate: {
		key: "turnoverRate",
		label: "Turnover rate",
		short: "TO%",
		format: "pct",
		lowerIsBetter: true,
		value: (t) =>
			ratio((s(t, "pssInt") + s(t, "fmbLost")) * trackedShare(t), plays(t)),
	},
	pointsPerDrive: {
		key: "pointsPerDrive",
		label: "Points per drive",
		short: "Pts/Dr",
		format: "dec2",
		value: (t) => ratio(s(t, "pts"), s(t, "drives")),
	},
	adot: {
		key: "adot",
		label: "Average depth of target",
		short: "aDOT",
		format: "dec1",
		value: (t) => ratio(s(t, "pssAir"), s(t, "pssTrk")),
	},
	dropbackRate: {
		key: "dropbackRate",
		label: "Dropback rate",
		short: "DB%",
		format: "pct",
		value: (t) => ratio(s(t, "drb"), plays(t)),
	},
	goRate: {
		key: "goRate",
		label: "Fourth-down go rate",
		short: "Go%",
		format: "pct",
		value: (t) => ratio(s(t, "fd4Go"), s(t, "fd4")),
	},
} satisfies Record<string, MetricDef>;

export const UNIT_METRICS: MetricDef[] = [
	TEAM_METRIC.epaPlay,
	TEAM_METRIC.success,
	TEAM_METRIC.epaDropback,
	TEAM_METRIC.epaRun,
	TEAM_METRIC.explosive,
	TEAM_METRIC.cpoe,
	TEAM_METRIC.yacRec,
	TEAM_METRIC.sackRate,
	TEAM_METRIC.turnoverRate,
	TEAM_METRIC.pointsPerDrive,
];

const scrimmagePlays = (t: StatTotals) =>
	s(t, "pss") + s(t, "pssSk") + s(t, "rus");

const netYards = (t: StatTotals) =>
	s(t, "pssYds") - s(t, "pssSkYds") + s(t, "rusYds");

export const CLASSIC_METRIC = {
	ydsPerPlay: {
		key: "ydsPerPlay",
		label: "Yards per play",
		short: "Y/P",
		format: "dec1",
		value: (t) => ratio(netYards(t), scrimmagePlays(t)),
	},
} satisfies Record<string, MetricDef>;

// Box score totals every game has recorded, so a season played before advanced tracking still gets ranked
export const CLASSIC_METRICS: MetricDef[] = [
	TEAM_METRIC.pointsPerDrive,
	CLASSIC_METRIC.ydsPerPlay,
	{
		key: "netYdsPerPass",
		label: "Net yards per pass attempt",
		short: "NY/A",
		format: "dec1",
		value: (t) =>
			ratio(s(t, "pssYds") - s(t, "pssSkYds"), s(t, "pss") + s(t, "pssSk")),
	},
	{
		key: "ydsPerRush",
		label: "Yards per carry",
		short: "Y/C",
		format: "dec1",
		value: (t) => ratio(s(t, "rusYds"), s(t, "rus")),
	},
	{
		key: "classicSackRate",
		label: "Sack rate",
		short: "Sk%",
		format: "pct",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "pssSk"), s(t, "pss") + s(t, "pssSk")),
	},
	{
		key: "turnoversPerDrive",
		label: "Turnovers per drive",
		short: "TO/Dr",
		format: "pct",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "pssInt") + s(t, "fmbLost"), s(t, "drives")),
	},
];

const NO_CONTEXT = { team: {}, league: {} };

export const valueOf = (def: MetricDef, t: StatTotals) =>
	def.value(t, NO_CONTEXT);

// Team rows keep what the defense allowed under opp keys, so the same metric reads offense from a row and defense from this view of it
export const defenseView = (t: StatTotals): StatTotals => ({
	...(t.advGp === undefined ? {} : { advGp: t.advGp }),
	...Object.fromEntries(
		Object.entries(t)
			.filter(
				([key]) => key.startsWith(OPP_PREFIX) && key.length > OPP_PREFIX.length,
			)
			.map(([key, value]) => [
				key.charAt(OPP_PREFIX.length).toLowerCase() +
					key.slice(OPP_PREFIX.length + 1),
				value,
			]),
	),
});

export const rankedSide = (
	def: MetricDef,
	tid: number,
	teams: TeamTotals[],
	side: "offense" | "defense",
) => {
	const read = (t: StatTotals) =>
		valueOf(def, side === "offense" ? t : defenseView(t));
	const values = teams.map((team) => read(team.totals));
	const own = teams.find((team) => team.tid === tid);
	const lowerIsBetter = (def.lowerIsBetter === true) !== (side === "defense");
	return rankAmong(own ? read(own.totals) : 0, values, lowerIsBetter);
};

export const unitRows = (
	tid: number,
	teams: TeamTotals[],
	metrics: MetricDef[] = UNIT_METRICS,
): UnitRow[] =>
	metrics.map((def) => ({
		metric: toAxis(def),
		offense: rankedSide(def, tid, teams, "offense"),
		defense: rankedSide(def, tid, teams, "defense"),
	}));
