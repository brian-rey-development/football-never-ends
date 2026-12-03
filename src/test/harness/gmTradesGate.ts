import { PHASE } from "../../common/constants.ts";
import { firstsSamples, tradeSamples } from "./balanceGate.ts";
import { MAX_FUTURE_FIRSTS_OWED } from "../../worker/core/trade/tradeIntent.ts";
import type { GateRow } from "./effectGate.ts";
import type {
	GmExitRow,
	RunResult,
	TeamSeasonRow,
	TradeRow,
} from "./runResult.ts";
import { mean, meanCi95, sd, welch } from "./stats.ts";
import {
	GRACE_SEASONS,
	MAX_CHANGES,
	RUN_SEASONS,
} from "../../worker/core/executive/testing/internals.ts";

// The rows that state a rule the code enforces (T4, G4 and G5) are gated once there is something to measure. The others are targets from the audit that asked for trade intent and GM turnover, and print as reports without failing a round.
export type GmTradesRun = Pick<
	RunResult,
	"seed" | "gms" | "teamSeasons" | "trades" | "decisions" | "gmExits"
>;

const Z_ONE_SIDED = 1.645;
const Z_TWO_SIDED = 1.96;
const MIN_RATIO = 1.5;
// What feat/realism trades before intent, from the six fast leagues of its last calibration
const FIRSTS_TODAY = 2.3;
const FIRSTS_TOLERANCE = 0.6;
const TRADES_TODAY = 19.7;
const TRADES_TOLERANCE = 5;
const BUSIEST_MEAN_LIMIT = 6;
const BUSIEST_MAX_LIMIT = 12;
const TENURE_MIN = 4;
const TENURE_MAX = 7;
const FIRED_RUN_LIMIT = 0.42;
// A two season job at three wins a season, which is where the owner's mood reaches the collapse of the grace period
const EXTREME_WIN_PCT = 0.25;
const SIDES = [0, 1] as const;

const fmt = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : String(x));

const report = (
	id: string,
	statement: string,
	pass: boolean,
	detail: string,
): GateRow => ({ id, statement, pass, detail, status: "report" });

const rule = (
	id: string,
	statement: string,
	pass: boolean,
	detail: string,
): GateRow => ({ id, statement, pass, detail });

const missing = (id: string, statement: string, what: string) =>
	report(id, statement, false, `no ${what} in these leagues`);

type PeriodSample = {
	strategy: NonNullable<TeamSeasonRow["strategy"]>;
	firstsSent: number;
	vetsReceived: number;
};

const lastSeasonOf = (run: GmTradesRun) =>
	Math.max(...run.teamSeasons.map((row) => row.season));

// A strategy holds from the offseason after a season to the end of the next playoffs, so that span is the unit a team's trades are counted over
const periodOf = (trade: TradeRow) =>
	(trade.phase ?? 0) > PHASE.PLAYOFFS ? trade.season : trade.season - 1;

const periodKey = (tid: number, season: number) => `${tid}:${season}`;

// The last season's period has no regular season after it, so it is left out
const emptyPeriods = (run: GmTradesRun) => {
	const last = lastSeasonOf(run);
	const samples = new Map<string, PeriodSample>();
	for (const row of run.teamSeasons) {
		if (row.strategy !== undefined && row.season < last) {
			samples.set(periodKey(row.tid, row.season), {
				strategy: row.strategy,
				firstsSent: 0,
				vetsReceived: 0,
			});
		}
	}
	return samples;
};

export const periodSamples = (run: GmTradesRun): PeriodSample[] => {
	const samples = emptyPeriods(run);
	for (const trade of run.trades) {
		for (const i of SIDES) {
			const sample = samples.get(periodKey(trade.tids[i], periodOf(trade)));
			if (sample && trade.sent) {
				sample.firstsSent += trade.sent[i].firsts;
				sample.vetsReceived += trade.sent[i === 0 ? 1 : 0].vets;
			}
		}
	}
	return [...samples.values()];
};

const sem = (xs: readonly number[]) => sd(xs) / Math.sqrt(xs.length);

// The interval of a ratio of two means, from the relative errors of both
const ratioCi = (high: readonly number[], low: readonly number[]) => {
	const ratio = mean(high) / mean(low);
	const relative = Math.hypot(sem(high) / mean(high), sem(low) / mean(low));
	const half = Z_TWO_SIDED * ratio * relative;
	return { ratio, low: ratio - half, high: ratio + half };
};

const strategyRatioRow = (
	id: string,
	statement: string,
	samples: readonly PeriodSample[],
	pick: (sample: PeriodSample) => number,
): GateRow => {
	const of = (strategy: PeriodSample["strategy"]) =>
		samples.filter((sample) => sample.strategy === strategy).map(pick);
	const [contending, rebuilding] = [of("contending"), of("rebuilding")];
	if (contending.length < 2 || rebuilding.length < 2) {
		return missing(id, statement, "strategy periods");
	}
	const { ratio, low, high } = ratioCi(contending, rebuilding);
	const { z } = welch(contending, rebuilding);
	return report(
		id,
		statement,
		ratio >= MIN_RATIO && z >= Z_ONE_SIDED,
		`contending ${fmt(mean(contending))} rebuilding ${fmt(mean(rebuilding))} per team and season, ratio ${fmt(ratio)} ci [${fmt(low)}, ${fmt(high)}] z ${fmt(z)} n ${contending.length}+${rebuilding.length}`,
	);
};

const nearRow = (
	id: string,
	statement: string,
	samples: readonly number[],
	target: number,
	tolerance: number,
): GateRow => {
	const ci = meanCi95(samples);
	return report(
		id,
		statement,
		Math.abs(ci.mean - target) <= tolerance,
		`mean ${fmt(ci.mean)} ci [${fmt(ci.low)}, ${fmt(ci.high)}] target ${target} within ${tolerance}, n ${samples.length}`,
	);
};

const pickStockRow = (runs: readonly GmTradesRun[]): GateRow => {
	const owed = runs.flatMap((run) =>
		run.trades.flatMap((trade) =>
			(trade.sent ?? []).map((side) => side.owedAfter),
		),
	);
	const statement = `no team owes more than ${MAX_FUTURE_FIRSTS_OWED} future firsts`;
	if (owed.length === 0) {
		return missing("T4", statement, "trade sides");
	}
	const worst = Math.max(...owed);
	const over = owed.filter((n) => n > MAX_FUTURE_FIRSTS_OWED).length;
	return rule(
		"T4",
		statement,
		worst <= MAX_FUTURE_FIRSTS_OWED,
		`most owed after any trade ${worst}, sides over the limit ${over} of ${owed.length}`,
	);
};

// The busiest team of each league season, in trades
const busiestSamples = (runs: readonly GmTradesRun[]) =>
	runs.flatMap((run) => {
		const bySeason = new Map<number, Map<number, number>>();
		for (const trade of run.trades) {
			const counts = bySeason.get(trade.season) ?? new Map<number, number>();
			for (const tid of trade.tids) {
				counts.set(tid, (counts.get(tid) ?? 0) + 1);
			}
			bySeason.set(trade.season, counts);
		}
		return [...bySeason.values()].map((counts) => Math.max(...counts.values()));
	});

const busiestRow = (runs: readonly GmTradesRun[]): GateRow => {
	const busiest = busiestSamples(runs);
	const statement = "the activity weight leaves no team trading without end";
	if (busiest.length === 0) {
		return missing("A1", statement, "trades");
	}
	const ci = meanCi95(busiest);
	const worst = Math.max(...busiest);
	return report(
		"A1",
		statement,
		ci.mean <= BUSIEST_MEAN_LIMIT && worst <= BUSIEST_MAX_LIMIT,
		`busiest team of a season makes ${fmt(ci.mean)} trades, ci [${fmt(ci.low)}, ${fmt(ci.high)}], most ${worst}, limits ${BUSIEST_MEAN_LIMIT} and ${BUSIEST_MAX_LIMIT}`,
	);
};

export const evaluateTradeIntent = (
	runs: readonly GmTradesRun[],
): GateRow[] => {
	const samples = runs.flatMap(periodSamples);
	return [
		strategyRatioRow(
			"T1",
			"contenders send about twice the firsts rebuilders send",
			samples,
			(sample) => sample.firstsSent,
		),
		strategyRatioRow(
			"T2",
			"contenders receive about twice the veterans aged 27 and over",
			samples,
			(sample) => sample.vetsReceived,
		),
		nearRow(
			"T3",
			"league firsts traded per season stay near today's level",
			firstsSamples(runs),
			FIRSTS_TODAY,
			FIRSTS_TOLERANCE,
		),
		pickStockRow(runs),
		nearRow(
			"T5",
			"league trades per season stay near today's level",
			tradeSamples(runs),
			TRADES_TODAY,
			TRADES_TOLERANCE,
		),
		busiestRow(runs),
	];
};

const gmRows = (run: GmTradesRun) =>
	run.teamSeasons.filter((row) => row.gmEid !== undefined);

const winPct = (rows: readonly TeamSeasonRow[]) => {
	const games = rows.reduce((n, row) => n + row.won + row.lost + row.tied, 0);
	const wins = rows.reduce((n, row) => n + row.won + row.tied / 2, 0);
	return games === 0 ? Number.NaN : wins / games;
};

// The seasons a GM who left ran his team, oldest first
const seasonsOf = (run: GmTradesRun, exit: GmExitRow) =>
	run.teamSeasons
		.filter((row) => row.tid === exit.tid && row.gmEid === exit.eid)
		.toSorted((a, b) => a.season - b.season);

type FiredGm = { seasons: number; record: number; run: number };

const firedGms = (runs: readonly GmTradesRun[]): FiredGm[] =>
	runs.flatMap((run) =>
		(run.gmExits ?? [])
			.filter((exit) => exit.reason === "fired")
			.map((exit) => seasonsOf(run, exit))
			.filter((rows) => rows.length > 0)
			.map((rows) => ({
				seasons: rows.length,
				record: winPct(rows),
				run: winPct(rows.slice(-RUN_SEASONS)),
			})),
	);

// GM seasons per departure, which does not shorten tenures that the end of the league cut off
const tenureSamples = (runs: readonly GmTradesRun[]) =>
	runs.flatMap((run) => {
		const exits = (run.gmExits ?? []).length;
		return exits === 0 ? [] : [gmRows(run).length / exits];
	});

const tenureRow = (runs: readonly GmTradesRun[]): GateRow => {
	const statement = `mean GM tenure is ${TENURE_MIN} to ${TENURE_MAX} seasons`;
	const samples = tenureSamples(runs);
	if (samples.length === 0) {
		return missing("G1", statement, "GM departures");
	}
	const ci = meanCi95(samples);
	const exits = runs.flatMap((run) => run.gmExits ?? []);
	const retired = exits.filter((exit) => exit.reason === "retired").length;
	return report(
		"G1",
		statement,
		ci.mean >= TENURE_MIN && ci.mean <= TENURE_MAX,
		`GM seasons per departure ${fmt(ci.mean)} ci [${fmt(ci.low)}, ${fmt(ci.high)}] over ${samples.length} leagues, ${exits.length - retired} fired and ${retired} retired`,
	);
};

const firedRunRow = (fired: readonly FiredGm[]): GateRow => {
	const statement = `fired GMs' teams averaged under ${FIRED_RUN_LIMIT} over their last three seasons`;
	if (fired.length < 2) {
		return missing("G2", statement, "fired GMs");
	}
	const ci = meanCi95(fired.map((gm) => gm.run));
	return report(
		"G2",
		statement,
		ci.high < FIRED_RUN_LIMIT,
		`win share ${fmt(ci.mean)} ci [${fmt(ci.low)}, ${fmt(ci.high)}] n ${fired.length}`,
	);
};

const graceRow = (fired: readonly FiredGm[]): GateRow => {
	const statement =
		"nobody is fired in the first two seasons but for a collapse";
	if (fired.length === 0) {
		return missing("G3", statement, "fired GMs");
	}
	const early = fired.filter((gm) => gm.seasons <= GRACE_SEASONS);
	const best = Math.max(0, ...early.map((gm) => gm.record));
	return report(
		"G3",
		statement,
		early.every((gm) => gm.record <= EXTREME_WIN_PCT),
		`${early.length} of ${fired.length} fired inside ${GRACE_SEASONS} seasons, best record among them ${fmt(best)}, collapse is ${EXTREME_WIN_PCT} or worse`,
	);
};

// A team that had a GM in its first season has to have one in every season
const staffedRow = (runs: readonly GmTradesRun[]): GateRow => {
	const gaps = runs.flatMap((run) => {
		const staffed = new Set(gmRows(run).map((row) => row.tid));
		return run.teamSeasons.filter(
			(row) => staffed.has(row.tid) && row.gmEid === undefined,
		);
	});
	const total = runs.reduce((n, run) => n + gmRows(run).length, 0);
	const statement = "every team always has a GM";
	return total === 0
		? missing("G4", statement, "GM seasons")
		: rule(
				"G4",
				statement,
				gaps.length === 0,
				`${gaps.length} team seasons without a GM, ${total} with one`,
			);
};

const changesPerSeason = (runs: readonly GmTradesRun[]) =>
	runs.flatMap((run) => {
		const seasons = [...new Set(run.teamSeasons.map((row) => row.season))];
		return seasons.map(
			(season) =>
				(run.gmExits ?? []).filter((exit) => exit.season === season).length,
		);
	});

const changesRow = (runs: readonly GmTradesRun[]): GateRow => {
	const samples = changesPerSeason(runs);
	const statement = "GM changes in a season stay inside what the NFL has seen";
	if (samples.length === 0 || Math.max(...samples) === 0) {
		return missing("G5", statement, "GM changes");
	}
	const ci = meanCi95(samples);
	const worst = Math.max(...samples);
	return rule(
		"G5",
		statement,
		worst <= MAX_CHANGES,
		`changes per season ${fmt(ci.mean)} ci [${fmt(ci.low)}, ${fmt(ci.high)}], most ${worst}, limit ${MAX_CHANGES}`,
	);
};

export const evaluateTurnover = (runs: readonly GmTradesRun[]): GateRow[] => {
	const fired = firedGms(runs);
	return [
		tenureRow(runs),
		firedRunRow(fired),
		graceRow(fired),
		staffedRow(runs),
		changesRow(runs),
	];
};

export const evaluateGmTrades = (runs: readonly GmTradesRun[]): GateRow[] => [
	...evaluateTradeIntent(runs),
	...evaluateTurnover(runs),
];
