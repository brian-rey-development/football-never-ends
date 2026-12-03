import {
	type PlayerGroup,
	M,
	stat,
	type MetricDef,
	type StatTotals,
} from "@fne/football";

const s = stat;
const ratio = (num: number, den: number) => (den > 0 ? num / den : 0);

const count = (
	key: string,
	label: string,
	short: string,
	value: (t: StatTotals) => number,
): MetricDef => ({
	key,
	label,
	short,
	format: "int",
	value,
});

const X = {
	qbAdot: {
		key: "qbAdot",
		tracked: true,
		label: "Average depth of target",
		short: "aDOT",
		format: "dec1",
		value: (t) => ratio(s(t, "pssAir"), s(t, "pssTrk")),
	},
	runExplosive: {
		key: "runExplosive",
		tracked: true,
		label: "Explosive run rate",
		short: "Expl%",
		format: "pct",
		value: (t) => ratio(s(t, "rusExpl"), s(t, "rusPly")),
	},
	tgtSuccess: {
		key: "tgtSuccess",
		tracked: true,
		label: "Target success rate",
		short: "Succ%",
		format: "pct",
		value: (t) => ratio(s(t, "tgtSucc"), s(t, "tgtTrk")),
	},
	q4Epa: {
		key: "q4Epa",
		tracked: true,
		label: "EPA per dropback, fourth quarter",
		short: "Q4 EPA/DB",
		format: "dec2",
		value: (t) => ratio(s(t, "drbQ4Epa"), s(t, "drbQ4")),
	},
	totalEpa: {
		key: "totalEpa",
		tracked: true,
		label: "Total EPA",
		short: "EPA",
		format: "dec1",
		value: (t) => s(t, "drbEpa") + s(t, "rusEpa") + s(t, "tgtEpa"),
	},
	sacks: count("sacks", "Sacks", "Sk", (t) => s(t, "defSk")),
	tfl: count("tfl", "Tackles for loss", "TFL", (t) => s(t, "defTckLoss")),
	ff: count("ff", "Forced fumbles", "FF", (t) => s(t, "defFmbFrc")),
	pd: count("pd", "Passes defended", "PD", (t) => s(t, "defPssDef")),
	ballPlays: count(
		"ballPlays",
		"Interceptions and passes defended",
		"Int+PD",
		(t) => s(t, "defInt") + s(t, "defPssDef"),
	),
	targets: count("targets", "Targets in coverage", "Tgt", (t) =>
		s(t, "covTgt"),
	),
	fga: count("fga", "Field goal attempts", "FGA", (t) => s(t, "fga")),
} satisfies Record<string, MetricDef>;

// Volume counts shown for context. More targets or more attempts is not better, so they get no percentile and no best value
export const CONTEXT_KEYS: ReadonlySet<string> = new Set(["targets", "fga"]);

export type GroupDef = {
	id: PlayerGroup;
	label: string;
	positions: readonly string[];
	volume: { label: string; value: (t: StatTotals) => number };
	minShare: number;
	x: MetricDef;
	y: MetricDef;
	bars: MetricDef[];
	table: MetricDef[];
};

export const GROUPS: GroupDef[] = [
	{
		id: "QB",
		label: "QB",
		positions: ["QB"],
		volume: { label: "Dropbacks", value: (t) => s(t, "drb") },
		minShare: 0.4,
		x: M.cpoe,
		y: M.epaPerDropback,
		bars: [M.epaPerDropback, M.cpoe, M.dropbackSuccess, X.qbAdot],
		table: [
			M.epaPerDropback,
			X.totalEpa,
			M.dropbackSuccess,
			M.cpoe,
			X.qbAdot,
			M.sackRate,
			M.intRate,
			X.q4Epa,
		],
	},
	{
		id: "RB",
		label: "RB",
		positions: ["RB"],
		volume: { label: "Designed runs", value: (t) => s(t, "rusPly") },
		minShare: 0.3,
		x: M.runSuccess,
		y: M.epaPerRun,
		bars: [M.epaPerRun, M.runSuccess, X.runExplosive, M.ypc],
		table: [
			M.epaPerRun,
			X.totalEpa,
			M.runSuccess,
			X.runExplosive,
			M.ypc,
			M.fmbRate,
		],
	},
	{
		id: "WR",
		label: "WR and TE",
		positions: ["WR", "TE"],
		volume: { label: "Targets", value: (t) => s(t, "tgtTrk") },
		minShare: 0.3,
		x: M.tgtAdot,
		y: M.epaPerTarget,
		bars: [M.epaPerTarget, M.yacPerRec, X.tgtSuccess, M.catchRate],
		table: [
			M.epaPerTarget,
			X.totalEpa,
			X.tgtSuccess,
			M.tgtAdot,
			M.yacPerRec,
			M.catchRate,
			M.ypr,
		],
	},
	{
		id: "PR",
		label: "Pass rush",
		positions: ["DL", "LB"],
		volume: { label: "Games", value: (t) => s(t, "gp") },
		minShare: 0.5,
		x: X.tfl,
		y: X.sacks,
		bars: [X.sacks, X.tfl, X.ff, X.pd],
		table: [X.sacks, X.tfl, X.ff, X.pd, M.tckPg],
	},
	{
		id: "COV",
		label: "Coverage",
		positions: ["CB", "S", "LB"],
		volume: { label: "Targets", value: (t) => s(t, "covTgt") },
		minShare: 0.3,
		x: M.covCmpPct,
		y: M.covEpaPerTgt,
		bars: [M.covEpaPerTgt, M.covCmpPct, X.targets, X.ballPlays],
		table: [M.covEpaPerTgt, M.covCmpPct, X.targets, X.ballPlays],
	},
	{
		id: "K",
		label: "K",
		positions: ["K"],
		volume: { label: "Field goal attempts", value: (t) => s(t, "fga") },
		minShare: 0.3,
		x: X.fga,
		y: M.fgOverExpected,
		bars: [M.fgOverExpected, M.fgPct, M.fgLongPct, M.xpPct],
		table: [M.fgOverExpected, M.fgPct, M.fgLongPct, M.xpPct, X.fga],
	},
];

export const groupOf = (id: PlayerGroup) =>
	GROUPS.find((g) => g.id === id) ?? GROUPS[0]!;

export const groupMetrics = (group: GroupDef) => [
	...new Map(
		[group.x, group.y, ...group.bars, ...group.table].map((m) => [m.key, m]),
	).values(),
];
