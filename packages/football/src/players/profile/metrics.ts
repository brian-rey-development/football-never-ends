import { qbRat } from "../../stats/qbRat.ts";
import type { ProfileValueFormat } from "./types.ts";

export type StatTotals = Readonly<Record<string, number>>;

export type MetricContext = { team: StatTotals; league: StatTotals };

export type MetricDef = {
	key: string;
	label: string;
	short: string;
	format: ProfileValueFormat;
	lowerIsBetter?: true;
	needsContext?: true;
	// Reads counters that only exist since advanced stats were tracked
	tracked?: true;
	value: (t: StatTotals, context: MetricContext) => number;
};

export const stat = (t: StatTotals, key: string) => t[key] ?? 0;
const s = stat;
const ratio = (num: number, den: number) => (den > 0 ? num / den : 0);
const perGame = (t: StatTotals, value: number) => ratio(value, s(t, "gp"));
const sum = (t: StatTotals, keys: readonly string[]) =>
	keys.reduce((acc, key) => acc + s(t, key), 0);

export const FG_BUCKETS = [
	{ label: "Under 30", made: ["fg0", "fg20"], att: ["fga0", "fga20"] },
	{ label: "30 to 39", made: ["fg30"], att: ["fga30"] },
	{ label: "40 to 49", made: ["fg40"], att: ["fga40"] },
	{ label: "50+", made: ["fg50"], att: ["fga50"] },
] as const;

export const FG_MADE: readonly string[] = FG_BUCKETS.flatMap((b) => b.made);
export const FG_ATT: readonly string[] = FG_BUCKETS.flatMap((b) => b.att);

const ANY_TD_BONUS = 20;
const ANY_INT_PENALTY = 45;

const tackles = (t: StatTotals) => s(t, "defTckSolo") + s(t, "defTckAst");
const touches = (t: StatTotals) => s(t, "rus") + s(t, "rec");
const scrimmage = (t: StatTotals) => s(t, "rusYds") + s(t, "recYds");
const dropbacks = (t: StatTotals) => s(t, "pss") + s(t, "pssSk");
const havoc = (t: StatTotals) =>
	sum(t, ["defSk", "defTckLoss", "defFmbFrc", "defPssDef", "defInt"]);
const ballPlays = (t: StatTotals) => s(t, "defPssDef") + s(t, "defInt");

const passerRating = (t: StatTotals) =>
	s(t, "pss") > 0
		? qbRat({
				pss: s(t, "pss"),
				pssCmp: s(t, "pssCmp"),
				pssInt: s(t, "pssInt"),
				pssYds: s(t, "pssYds"),
				pssTD: s(t, "pssTD"),
			})
		: 0;

const anya = (t: StatTotals) =>
	ratio(
		s(t, "pssYds") +
			ANY_TD_BONUS * s(t, "pssTD") -
			ANY_INT_PENALTY * s(t, "pssInt") -
			s(t, "pssSkYds"),
		dropbacks(t),
	);

const metric = (def: MetricDef) => def;

export const M = {
	anya: metric({
		key: "anya",
		label: "Adjusted net yards per attempt",
		short: "ANY/A",
		format: "dec2",
		value: anya,
	}),
	nya: metric({
		key: "nya",
		label: "Net yards per attempt",
		short: "NY/A",
		format: "dec2",
		value: (t) => ratio(s(t, "pssYds") - s(t, "pssSkYds"), dropbacks(t)),
	}),
	ypa: metric({
		key: "ypa",
		label: "Yards per attempt",
		short: "Y/A",
		format: "dec1",
		value: (t) => ratio(s(t, "pssYds"), s(t, "pss")),
	}),
	cmpPct: metric({
		key: "cmpPct",
		label: "Completion rate",
		short: "Cmp%",
		format: "pct",
		value: (t) => ratio(s(t, "pssCmp"), s(t, "pss")),
	}),
	qbRat: metric({
		key: "qbRat",
		label: "Passer rating",
		short: "Rate",
		format: "dec1",
		value: passerRating,
	}),
	tdRate: metric({
		key: "tdRate",
		label: "Touchdown rate",
		short: "TD%",
		format: "pct",
		value: (t) => ratio(s(t, "pssTD"), s(t, "pss")),
	}),
	intRate: metric({
		key: "intRate",
		label: "Interception rate",
		short: "Int%",
		format: "pct",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "pssInt"), s(t, "pss")),
	}),
	sackRate: metric({
		key: "sackRate",
		label: "Sack rate",
		short: "Sk%",
		format: "pct",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "pssSk"), dropbacks(t)),
	}),
	passYdsPg: metric({
		key: "passYdsPg",
		label: "Passing yards per game",
		short: "Yds/G",
		format: "dec1",
		value: (t) => perGame(t, s(t, "pssYds")),
	}),
	rusYdsPg: metric({
		key: "rusYdsPg",
		label: "Rushing yards per game",
		short: "Rush/G",
		format: "dec1",
		value: (t) => perGame(t, s(t, "rusYds")),
	}),
	ypc: metric({
		key: "ypc",
		label: "Yards per carry",
		short: "Y/C",
		format: "dec1",
		value: (t) => ratio(s(t, "rusYds"), s(t, "rus")),
	}),
	ypTouch: metric({
		key: "ypTouch",
		label: "Yards per touch",
		short: "Y/Tch",
		format: "dec1",
		value: (t) => ratio(scrimmage(t), touches(t)),
	}),
	scrimPg: metric({
		key: "scrimPg",
		label: "Scrimmage yards per game",
		short: "Scrim/G",
		format: "dec1",
		value: (t) => perGame(t, scrimmage(t)),
	}),
	touchesPg: metric({
		key: "touchesPg",
		label: "Touches per game",
		short: "Tch/G",
		format: "dec1",
		value: (t) => perGame(t, touches(t)),
	}),
	rushShare: metric({
		key: "rushShare",
		label: "Share of team carries",
		short: "Car%",
		format: "pct",
		needsContext: true,
		value: (t, { team }) => ratio(s(t, "rus"), s(team, "rus")),
	}),
	fmbRate: metric({
		key: "fmbRate",
		label: "Fumbles lost per touch",
		short: "FL%",
		format: "pct",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "fmbLost"), touches(t)),
	}),
	tgtShare: metric({
		key: "tgtShare",
		label: "Target share",
		short: "Tgt%",
		format: "pct",
		needsContext: true,
		value: (t, { team }) => ratio(s(t, "tgt"), s(team, "pss")),
	}),
	recYdsShare: metric({
		key: "recYdsShare",
		label: "Share of team receiving yards",
		short: "Yds%",
		format: "pct",
		needsContext: true,
		value: (t, { team }) => ratio(s(t, "recYds"), s(team, "recYds")),
	}),
	ypt: metric({
		key: "ypt",
		label: "Yards per target",
		short: "Y/Tgt",
		format: "dec1",
		value: (t) => ratio(s(t, "recYds"), s(t, "tgt")),
	}),
	catchRate: metric({
		key: "catchRate",
		label: "Catch rate",
		short: "Ctch%",
		format: "pct",
		value: (t) => ratio(s(t, "rec"), s(t, "tgt")),
	}),
	ypr: metric({
		key: "ypr",
		label: "Yards per reception",
		short: "Y/R",
		format: "dec1",
		value: (t) => ratio(s(t, "recYds"), s(t, "rec")),
	}),
	recTdRate: metric({
		key: "recTdRate",
		label: "Touchdowns per target",
		short: "TD/Tgt",
		format: "pct",
		value: (t) => ratio(s(t, "recTD"), s(t, "tgt")),
	}),
	recYdsPg: metric({
		key: "recYdsPg",
		label: "Receiving yards per game",
		short: "Rec/G",
		format: "dec1",
		value: (t) => perGame(t, s(t, "recYds")),
	}),
	pbwr: metric({
		key: "pbwr",
		label: "Pass block win rate",
		short: "PBWR",
		format: "pct",
		value: (t) => ratio(s(t, "pbw"), s(t, "pba")),
	}),
	rbwr: metric({
		key: "rbwr",
		label: "Run block win rate",
		short: "RBWR",
		format: "pct",
		value: (t) => ratio(s(t, "rbw"), s(t, "rba")),
	}),
	skAlwRate: metric({
		key: "skAlwRate",
		label: "Sacks allowed per pass block",
		short: "SkAlw%",
		format: "pct",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "skAlw"), s(t, "pba")),
	}),
	blocksPg: metric({
		key: "blocksPg",
		label: "Blocks per game",
		short: "Blk/G",
		format: "dec1",
		value: (t) => perGame(t, s(t, "pba") + s(t, "rba")),
	}),
	havocPg: metric({
		key: "havocPg",
		label: "Havoc plays per game",
		short: "Hvc/G",
		format: "dec2",
		value: (t) => perGame(t, havoc(t)),
	}),
	sacksPg: metric({
		key: "sacksPg",
		label: "Sacks per game",
		short: "Sk/G",
		format: "dec2",
		value: (t) => perGame(t, s(t, "defSk")),
	}),
	sackShare: metric({
		key: "sackShare",
		label: "Share of team sacks",
		short: "Sk%",
		format: "pct",
		needsContext: true,
		value: (t, { team }) => ratio(s(t, "defSk"), s(team, "defSk")),
	}),
	tflPg: metric({
		key: "tflPg",
		label: "Tackles for loss per game",
		short: "TFL/G",
		format: "dec2",
		value: (t) => perGame(t, s(t, "defTckLoss")),
	}),
	tckPg: metric({
		key: "tckPg",
		label: "Tackles per game",
		short: "Tck/G",
		format: "dec1",
		value: (t) => perGame(t, tackles(t)),
	}),
	tckShare: metric({
		key: "tckShare",
		label: "Share of team tackles",
		short: "Tck%",
		format: "pct",
		needsContext: true,
		value: (t, { team }) => ratio(tackles(t), tackles(team)),
	}),
	ffPg: metric({
		key: "ffPg",
		label: "Forced fumbles per game",
		short: "FF/G",
		format: "dec2",
		value: (t) => perGame(t, s(t, "defFmbFrc")),
	}),
	ballPg: metric({
		key: "ballPg",
		label: "Passes defended and picks per game",
		short: "Ball/G",
		format: "dec2",
		value: (t) => perGame(t, ballPlays(t)),
	}),
	ballShare: metric({
		key: "ballShare",
		label: "Share of team passes defended",
		short: "PD%",
		format: "pct",
		needsContext: true,
		value: (t, { team }) => ratio(ballPlays(t), ballPlays(team)),
	}),
	intPg: metric({
		key: "intPg",
		label: "Interceptions per game",
		short: "Int/G",
		format: "dec2",
		value: (t) => perGame(t, s(t, "defInt")),
	}),
	fgPct: metric({
		key: "fgPct",
		label: "Field goal rate",
		short: "FG%",
		format: "pct",
		value: (t) => ratio(sum(t, FG_MADE), sum(t, FG_ATT)),
	}),
	fgLongPct: metric({
		key: "fgLongPct",
		label: "Field goal rate, 40+",
		short: "40+%",
		format: "pct",
		value: (t) => ratio(sum(t, ["fg40", "fg50"]), sum(t, ["fga40", "fga50"])),
	}),
	xpPct: metric({
		key: "xpPct",
		label: "Extra point rate",
		short: "XP%",
		format: "pct",
		value: (t) => ratio(s(t, "xp"), s(t, "xpa")),
	}),
	fgMadePg: metric({
		key: "fgMadePg",
		label: "Field goals made",
		short: "FGM",
		format: "dec1",
		value: (t) => perGame(t, sum(t, FG_MADE)),
	}),
	pntAvg: metric({
		key: "pntAvg",
		label: "Yards per punt",
		short: "Y/P",
		format: "dec1",
		value: (t) => ratio(s(t, "pntYds"), s(t, "pnt")),
	}),
	pntIn20: metric({
		key: "pntIn20",
		label: "Inside the 20 rate",
		short: "In20%",
		format: "pct",
		value: (t) => ratio(s(t, "pntIn20"), s(t, "pnt")),
	}),
	pntTB: metric({
		key: "pntTB",
		label: "Touchback rate",
		short: "TB%",
		format: "pct",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "pntTB"), s(t, "pnt")),
	}),
	fgOverExpected: metric({
		key: "fgOverExpected",
		label: "Field goal rate over expected",
		short: "FGOE",
		format: "pct",
		needsContext: true,
		value: (t, { league }) =>
			s(t, "fgaTrk") > 0
				? ratio(s(t, "fgTrk") - s(t, "fgExp"), s(t, "fgaTrk"))
				: fgOverExpected(t, league),
	}),
	epaPerDropback: metric({
		key: "epaPerDropback",
		tracked: true,
		label: "EPA per dropback",
		short: "EPA/DB",
		format: "dec2",
		value: (t) => ratio(s(t, "drbEpa"), s(t, "drb")),
	}),
	dropbackSuccess: metric({
		key: "dropbackSuccess",
		tracked: true,
		label: "Dropback success rate",
		short: "Succ%",
		format: "pct",
		value: (t) => ratio(s(t, "drbSucc"), s(t, "drb")),
	}),
	cpoe: metric({
		key: "cpoe",
		tracked: true,
		label: "Completion percentage over expected",
		short: "CPOE",
		format: "pct",
		value: (t) => ratio(s(t, "pssCmpTrk") - s(t, "pssCmpExp"), s(t, "pssTrk")),
	}),
	epaPerRun: metric({
		key: "epaPerRun",
		tracked: true,
		label: "EPA per run",
		short: "EPA/Run",
		format: "dec2",
		value: (t) => ratio(s(t, "rusEpa"), s(t, "rusPly")),
	}),
	runSuccess: metric({
		key: "runSuccess",
		tracked: true,
		label: "Run success rate",
		short: "Succ%",
		format: "pct",
		value: (t) => ratio(s(t, "rusSucc"), s(t, "rusPly")),
	}),
	epaPerTarget: metric({
		key: "epaPerTarget",
		tracked: true,
		label: "EPA per target",
		short: "EPA/Tgt",
		format: "dec2",
		value: (t) => ratio(s(t, "tgtEpa"), s(t, "tgtTrk")),
	}),
	tgtAdot: metric({
		key: "tgtAdot",
		tracked: true,
		label: "Average depth of target",
		short: "aDOT",
		format: "dec1",
		value: (t) => ratio(s(t, "tgtAir"), s(t, "tgtTrk")),
	}),
	yacPerRec: metric({
		key: "yacPerRec",
		tracked: true,
		label: "Yards after catch per reception",
		short: "YAC/R",
		format: "dec1",
		value: (t) => ratio(s(t, "recYac"), s(t, "recTrk")),
	}),
	covEpaPerTgt: metric({
		key: "covEpaPerTgt",
		tracked: true,
		label: "EPA allowed per target",
		short: "EPA/Tgt",
		format: "dec2",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "covEpa"), s(t, "covTgt")),
	}),
	covCmpPct: metric({
		key: "covCmpPct",
		tracked: true,
		label: "Completion rate allowed",
		short: "Cmp%",
		format: "pct",
		lowerIsBetter: true,
		value: (t) => ratio(s(t, "covCmp"), s(t, "covTgt")),
	}),
} satisfies Record<string, MetricDef>;

// The expected rate weights the league's make rate in each distance range by the kicker's attempts there, so long kickers are not punished for harder kicks
function fgOverExpected(t: StatTotals, league: StatTotals) {
	const attempts = sum(t, FG_ATT);
	const expected = FG_BUCKETS.reduce(
		(acc, b) =>
			acc + sum(t, b.att) * ratio(sum(league, b.made), sum(league, b.att)),
		0,
	);
	return ratio(sum(t, FG_MADE) - expected, attempts);
}

export const fgBucketsOf = (t: StatTotals) =>
	FG_BUCKETS.map((b) => ({
		label: b.label,
		made: sum(t, b.made),
		att: sum(t, b.att),
	}));
