import type { ProfileValueFormat } from "./types.ts";
import { FG_ATT, M, stat, type MetricDef, type StatTotals } from "./metrics.ts";

export type Column = {
	label: string;
	key: string;
	format?: ProfileValueFormat;
};

export type Lead =
	| { kind: "scatter"; title: string; x: MetricDef; y: MetricDef }
	| { kind: "distribution"; title: string; metric: MetricDef };

export type PositionConfig = {
	name: string;
	volume: (t: StatTotals) => number;
	minVolumeShare: number;
	// Metrics drawn as percentile bars, grouped by the dimension of play they measure
	groups: [string, MetricDef[]][];
	// Volume and overlapping figures, listed with their medians and no bar
	supporting: MetricDef[];
	lead: Lead;
	// Shown instead of lead in seasons played before advanced stats were tracked
	untrackedLead?: Lead;
	game: MetricDef;
	market: MetricDef[];
	season: Column[];
	log: Column[];
	career: Column[];
	advanced: MetricDef[];
};

const s = stat;
const OFFENSE_SHARE = 0.3;
const DEFENSE_SHARE = 0.4;

const col = (
	label: string,
	key: string,
	format?: ProfileValueFormat,
): Column => ({ label, key, format });
const GP = col("Games", "gp");
const GS = col("Starts", "gs");
const AV = col("Approx. value", "av");

const DEF_LOG = [
	col("Tck", "defTck"),
	col("TFL", "defTckLoss"),
	col("Sk", "defSk", "dec1"),
	col("PD", "defPssDef"),
	col("Int", "defInt"),
	col("FF", "defFmbFrc"),
];
const DEF_CAREER = [
	col("G", "gp"),
	col("GS", "gs"),
	...DEF_LOG,
	col("AV", "av"),
];

const defense = (
	name: string,
	groups: [string, MetricDef[]][],
	supporting: MetricDef[],
	lead: Lead,
	game: MetricDef,
	market: MetricDef[],
	advanced: MetricDef[],
): PositionConfig => ({
	name,
	volume: (t) => s(t, "gs"),
	minVolumeShare: DEFENSE_SHARE,
	groups,
	supporting,
	lead,
	game,
	market,
	season: [
		GP,
		GS,
		col("Tackles", "defTck"),
		col("Sacks", "defSk", "dec1"),
		col("Passes defended", "defPssDef"),
		col("Interceptions", "defInt"),
		AV,
	],
	log: DEF_LOG,
	career: DEF_CAREER,
	advanced,
});

const RECEIVER_SEASON = [
	GP,
	GS,
	col("Targets", "tgt"),
	col("Receptions", "rec"),
	col("Receiving yards", "recYds"),
	col("Touchdowns", "recTD"),
	AV,
];
const RECEIVER_LOG = [
	col("Tgt", "tgt"),
	col("Rec", "rec"),
	col("Yds", "recYds"),
	col("TD", "recTD"),
	col("Lng", "recLng"),
];

const receiver = (
	name: string,
	extra: [string, MetricDef[]][],
): PositionConfig => ({
	name,
	volume: (t) => s(t, "tgt") + s(t, "rba") / 4,
	minVolumeShare: OFFENSE_SHARE,
	groups: [
		["Receiving efficiency", [M.epaPerTarget, M.ypt, M.catchRate, M.yacPerRec]],
		["Usage", [M.tgtShare, M.recYdsShare]],
		["Production", [M.recYdsPg, M.recTdRate]],
		...extra,
	],
	supporting: [M.ypr, M.tgtAdot],
	lead: {
		kind: "scatter",
		title: "Usage and efficiency",
		x: M.tgtShare,
		y: M.ypt,
	},
	game: M.recYdsPg,
	market: [M.recYdsPg, M.ypt, M.tgtShare],
	season: RECEIVER_SEASON,
	log: RECEIVER_LOG,
	career: [
		col("G", "gp"),
		col("GS", "gs"),
		...RECEIVER_LOG.slice(0, 4),
		col("AV", "av"),
	],
	advanced: [M.ypt, M.catchRate, M.ypr, M.recTdRate, M.recYdsPg],
});

const QB: PositionConfig = {
	name: "Quarterback",
	volume: (t) => s(t, "pss"),
	minVolumeShare: OFFENSE_SHARE,
	groups: [
		["Passing impact", [M.epaPerDropback, M.anya, M.dropbackSuccess]],
		["Accuracy", [M.cpoe, M.cmpPct]],
		["Ball security", [M.intRate]],
		["Sack avoidance", [M.sackRate]],
		["Production", [M.tdRate, M.passYdsPg]],
	],
	supporting: [M.nya, M.ypa, M.rusYdsPg, M.qbRat],
	lead: {
		kind: "scatter",
		title: "Passing efficiency",
		x: M.cpoe,
		y: M.epaPerDropback,
	},
	untrackedLead: {
		kind: "scatter",
		title: "Passing efficiency",
		x: M.cmpPct,
		y: M.anya,
	},
	game: M.qbRat,
	market: [M.anya, M.qbRat, M.passYdsPg],
	season: [
		GP,
		GS,
		col("Passing yards", "pssYds"),
		col("Touchdowns", "pssTD"),
		col("Interceptions", "pssInt"),
		col("Sacks taken", "pssSk"),
		AV,
	],
	log: [
		col("Cmp", "pssCmp"),
		col("Att", "pss"),
		col("Yds", "pssYds"),
		col("TD", "pssTD"),
		col("Int", "pssInt"),
		col("Sk", "pssSk"),
		col("Rush", "rusYds"),
	],
	career: [
		col("G", "gp"),
		col("GS", "gs"),
		col("Cmp", "pssCmp"),
		col("Att", "pss"),
		col("Yds", "pssYds"),
		col("TD", "pssTD"),
		col("Int", "pssInt"),
		col("AV", "av"),
	],
	advanced: [
		M.anya,
		M.nya,
		M.ypa,
		M.cmpPct,
		M.qbRat,
		M.tdRate,
		M.intRate,
		M.sackRate,
	],
};

const RB: PositionConfig = {
	name: "Running back",
	volume: (t) => s(t, "rus"),
	minVolumeShare: OFFENSE_SHARE,
	groups: [
		["Rushing efficiency", [M.epaPerRun, M.runSuccess, M.ypc]],
		["Production", [M.scrimPg, M.ypTouch]],
		["Usage", [M.rushShare, M.tgtShare]],
		["Ball security", [M.fmbRate]],
	],
	supporting: [M.touchesPg],
	lead: {
		kind: "scatter",
		title: "Workload and efficiency",
		x: M.rushShare,
		y: M.ypTouch,
	},
	game: M.scrimPg,
	market: [M.scrimPg, M.ypTouch, M.ypc],
	season: [
		GP,
		GS,
		col("Carries", "rus"),
		col("Rushing yards", "rusYds"),
		col("Receptions", "rec"),
		col("Touchdowns", "rusTD"),
		AV,
	],
	log: [
		col("Car", "rus"),
		col("Yds", "rusYds"),
		col("TD", "rusTD"),
		col("Lng", "rusLng"),
		col("Rec", "rec"),
		col("RecYds", "recYds"),
	],
	career: [
		col("G", "gp"),
		col("GS", "gs"),
		col("Car", "rus"),
		col("Yds", "rusYds"),
		col("TD", "rusTD"),
		col("Rec", "rec"),
		col("RecYds", "recYds"),
		col("AV", "av"),
	],
	advanced: [M.ypc, M.ypTouch, M.scrimPg, M.touchesPg, M.fmbRate],
};

const OL: PositionConfig = {
	name: "Offensive line",
	volume: (t) => s(t, "pba") + s(t, "rba"),
	minVolumeShare: OFFENSE_SHARE,
	groups: [
		["Pass protection", [M.pbwr, M.skAlwRate]],
		["Run blocking", [M.rbwr]],
	],
	supporting: [M.blocksPg],
	lead: {
		kind: "scatter",
		title: "Pass and run blocking",
		x: M.rbwr,
		y: M.pbwr,
	},
	game: M.pbwr,
	market: [M.pbwr, M.rbwr],
	season: [
		GP,
		GS,
		col("Pass blocks", "pba"),
		col("Pass block wins", "pbw"),
		col("Run blocks", "rba"),
		col("Sacks allowed", "skAlw"),
		AV,
	],
	log: [
		col("PBW", "pbw"),
		col("PBA", "pba"),
		col("RBW", "rbw"),
		col("RBA", "rba"),
		col("SkAlw", "skAlw"),
	],
	career: [
		col("G", "gp"),
		col("GS", "gs"),
		col("PBW", "pbw"),
		col("PBA", "pba"),
		col("RBW", "rbw"),
		col("RBA", "rba"),
		col("SkAlw", "skAlw"),
		col("AV", "av"),
	],
	advanced: [M.pbwr, M.rbwr, M.skAlwRate, M.blocksPg],
};

const K: PositionConfig = {
	name: "Kicker",
	volume: (t) => FG_ATT.reduce((acc, key) => acc + s(t, key), 0),
	minVolumeShare: OFFENSE_SHARE,
	groups: [
		["Accuracy", [M.fgOverExpected, M.fgPct, M.fgLongPct]],
		["Extra points", [M.xpPct]],
	],
	supporting: [M.fgMadePg],
	lead: {
		kind: "distribution",
		title: "Field goal rate over expected",
		metric: M.fgOverExpected,
	},
	game: M.fgMadePg,
	market: [M.fgOverExpected, M.fgPct],
	season: [
		GP,
		col("Field goals", "fg"),
		col("Attempts", "fga"),
		col("Long", "fgLng"),
		col("Extra points", "xp"),
		AV,
	],
	log: [
		col("FG", "fg"),
		col("FGA", "fga"),
		col("Lng", "fgLng"),
		col("XP", "xp"),
		col("XPA", "xpa"),
	],
	career: [
		col("G", "gp"),
		col("FG", "fg"),
		col("FGA", "fga"),
		col("Lng", "fgLng"),
		col("XP", "xp"),
		col("XPA", "xpa"),
		col("AV", "av"),
	],
	advanced: [M.fgPct, M.fgLongPct, M.xpPct],
};

const P: PositionConfig = {
	name: "Punter",
	volume: (t) => s(t, "pnt"),
	minVolumeShare: OFFENSE_SHARE,
	groups: [
		["Distance", [M.pntAvg]],
		["Placement", [M.pntIn20, M.pntTB]],
	],
	supporting: [],
	lead: { kind: "distribution", title: "Yards per punt", metric: M.pntAvg },
	game: M.pntAvg,
	market: [M.pntAvg, M.pntIn20],
	season: [
		GP,
		col("Punts", "pnt"),
		col("Yards", "pntYds"),
		col("Inside 20", "pntIn20"),
		col("Touchbacks", "pntTB"),
		AV,
	],
	log: [
		col("Pnt", "pnt"),
		col("Yds", "pntYds"),
		col("Lng", "pntLng"),
		col("In20", "pntIn20"),
		col("TB", "pntTB"),
	],
	career: [
		col("G", "gp"),
		col("Pnt", "pnt"),
		col("Yds", "pntYds"),
		col("In20", "pntIn20"),
		col("TB", "pntTB"),
		col("AV", "av"),
	],
	advanced: [M.pntAvg, M.pntIn20, M.pntTB],
};

const DISRUPTION: [string, MetricDef[]] = [
	"Disruption",
	[M.havocPg, M.sacksPg],
];
const RUN_DEFENSE: [string, MetricDef[]] = [
	"Run defense",
	[M.tflPg, M.tckShare],
];
const COVERAGE: [string, MetricDef[]] = [
	"Coverage",
	[M.covEpaPerTgt, M.covCmpPct],
];
const BALL_SKILLS: [string, MetricDef[]] = ["Ball skills", [M.ballPg, M.intPg]];

const BY_POSITION: Record<string, PositionConfig> = {
	QB,
	RB,
	WR: receiver("Wide receiver", []),
	TE: receiver("Tight end", [["Blocking", [M.rbwr, M.pbwr]]]),
	OL,
	DL: defense(
		"Defensive line",
		[DISRUPTION, RUN_DEFENSE],
		[M.sackShare, M.tckPg],
		{ kind: "scatter", title: "Disruption", x: M.tflPg, y: M.sacksPg },
		M.havocPg,
		[M.havocPg, M.sacksPg],
		[M.sacksPg, M.tflPg, M.havocPg, M.tckPg, M.ffPg],
	),
	LB: defense(
		"Linebacker",
		[DISRUPTION, RUN_DEFENSE, ["Coverage", [M.ballPg]]],
		[M.tckPg],
		{
			kind: "distribution",
			title: "Share of team tackles",
			metric: M.tckShare,
		},
		M.tckPg,
		[M.tckShare, M.havocPg],
		[M.tckPg, M.tflPg, M.sacksPg, M.havocPg, M.ballPg],
	),
	CB: defense(
		"Cornerback",
		[COVERAGE, BALL_SKILLS, ["Tackling", [M.tckShare, M.ffPg]]],
		[M.ballShare, M.tckPg],
		{
			kind: "distribution",
			title: "Passes defended and picks per game",
			metric: M.ballPg,
		},
		M.ballPg,
		[M.ballPg, M.ballShare],
		[M.ballPg, M.intPg, M.tckPg, M.ffPg],
	),
	S: defense(
		"Safety",
		[COVERAGE, BALL_SKILLS, ["Run support", [M.tflPg, M.tckShare]]],
		[M.ballShare, M.tckPg],
		{
			kind: "scatter",
			title: "Range and ball skills",
			x: M.tckShare,
			y: M.ballPg,
		},
		M.tckPg,
		[M.ballPg, M.tckShare],
		[M.ballPg, M.intPg, M.tckPg, M.tflPg],
	),
	K,
	P,
};

export const getPositionConfig = (pos: string) => BY_POSITION[pos];
