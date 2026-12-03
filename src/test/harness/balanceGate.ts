import type { GateRow } from "./effectGate.ts";
import type {
	BalanceRun,
	NflReference,
	SigningRow,
	TeamSeasonRow,
} from "./runResult.ts";
import { binomialUpper, equivalent, mean, pearson, sd } from "./stats.ts";

const Z_ONE_SIDED = 1.645;

// Fixed in the plan before any result exists
export const BALANCE_MARGINS = {
	winSpread: { absolute: 0.3 },
	persistence: { absolute: 0.08 },
	tradesPerSeason: { relative: 0.1 },
	firstsPerSeason: { relative: 0.15 },
	payrollSd: { relative: 0.1 },
	shareAtCap: { absolute: 0.05 },
	draftAge: { absolute: 0.1 },
	signingAge: { absolute: 0.3 },
	contractYears: { absolute: 0.15 },
	reSignYears: { absolute: 0.15 },
	stressWinDelta: 2.0,
	archetypeWinDelta: 1.0,
	titleAlpha: 0.001,
	titleShare: 0.2,
	playoffRateGap: 0.08,
} as const;

const fmt = (x: number) => x.toFixed(3);

const seasonsOf = (run: BalanceRun) =>
	[...new Set(run.teamSeasons.map((row) => row.season))].sort((a, b) => a - b);

const rowsOf = (run: BalanceRun, season: number) =>
	run.teamSeasons.filter((row) => row.season === season);

const perLeagueSeason = (
	runs: readonly BalanceRun[],
	sample: (rows: TeamSeasonRow[], run: BalanceRun, season: number) => number,
) =>
	runs.flatMap((run) =>
		seasonsOf(run).map((season) => sample(rowsOf(run, season), run, season)),
	);

const winSpreadSamples = (runs: readonly BalanceRun[]) =>
	perLeagueSeason(runs, (rows) => sd(rows.map((row) => row.won)));

const persistenceSamples = (runs: readonly BalanceRun[]) =>
	runs.map((run) => {
		const seasons = seasonsOf(run);
		const now: number[] = [];
		const next: number[] = [];
		for (const season of seasons.slice(0, -1)) {
			const following = new Map(
				rowsOf(run, season + 1).map((row) => [row.tid, row.won]),
			);
			for (const row of rowsOf(run, season)) {
				const later = following.get(row.tid);
				if (later !== undefined) {
					now.push(row.won);
					next.push(later);
				}
			}
		}
		return pearson(now, next);
	});

export const tradeSamples = (runs: readonly BalanceRun[]) =>
	perLeagueSeason(
		runs,
		(_rows, run, season) =>
			run.trades.filter((t) => t.season === season).length,
	);

export const firstsSamples = (runs: readonly BalanceRun[]) =>
	perLeagueSeason(runs, (_rows, run, season) =>
		run.trades
			.filter((t) => t.season === season)
			.reduce((total, t) => total + t.firsts, 0),
	);

const payrollSdSamples = (runs: readonly BalanceRun[]) =>
	perLeagueSeason(runs, (rows) => sd(rows.map((row) => row.payroll)));

const shareAtCapSamples = (runs: readonly BalanceRun[], minContract: number) =>
	perLeagueSeason(
		runs,
		(rows) =>
			rows.filter((row) => row.capRoom <= minContract).length / rows.length,
	);

const seModel = (a: readonly number[], b: readonly number[]) =>
	Math.sqrt(sd(a) ** 2 / a.length + sd(b) ** 2 / b.length);

type Margin = { absolute: number } | { relative: number };

const equivalenceRow = (
	id: string,
	statement: string,
	on: readonly number[],
	off: readonly number[],
	margin: Margin,
): GateRow => {
	const diff = mean(on) - mean(off);
	const limit =
		"absolute" in margin
			? margin.absolute
			: margin.relative * Math.abs(mean(off));
	return {
		id,
		statement,
		pass: equivalent(diff, seModel(on, off), limit),
		detail: `on ${fmt(mean(on))} off ${fmt(mean(off))} diff ${fmt(diff)} se ${fmt(seModel(on, off))} margin ${fmt(limit)} n ${on.length}/${off.length}`,
	};
};

const evaluateLeagueMetrics = (
	on: readonly BalanceRun[],
	off: readonly BalanceRun[],
	minContract: number,
): GateRow[] => {
	const m = BALANCE_MARGINS;
	return [
		equivalenceRow(
			"spread",
			"standard deviation of wins",
			winSpreadSamples(on),
			winSpreadSamples(off),
			m.winSpread,
		),
		equivalenceRow(
			"persistence",
			"year to year win correlation",
			persistenceSamples(on),
			persistenceSamples(off),
			m.persistence,
		),
		equivalenceRow(
			"trades",
			"trades per season",
			tradeSamples(on),
			tradeSamples(off),
			m.tradesPerSeason,
		),
		equivalenceRow(
			"firsts",
			"first round picks traded per season",
			firstsSamples(on),
			firstsSamples(off),
			m.firstsPerSeason,
		),
		equivalenceRow(
			"payrollSd",
			"payroll standard deviation",
			payrollSdSamples(on),
			payrollSdSamples(off),
			m.payrollSd,
		),
		equivalenceRow(
			"atCap",
			"share of teams at the cap",
			shareAtCapSamples(on, minContract),
			shareAtCapSamples(off, minContract),
			m.shareAtCap,
		),
	];
};

const nflRow = (
	id: string,
	statement: string,
	on: readonly number[],
	off: readonly number[],
	nfl: number,
): GateRow => {
	const onGap = Math.abs(mean(on) - nfl);
	const offGap = Math.abs(mean(off) - nfl);
	const se = sd(on) / Math.sqrt(on.length);
	return {
		id,
		statement,
		pass: onGap <= offGap + Z_ONE_SIDED * se,
		detail: `nfl ${fmt(nfl)} on ${fmt(mean(on))} off ${fmt(mean(off))} gap on ${fmt(onGap)} off ${fmt(offGap)} se ${fmt(se)}`,
	};
};

const evaluateNfl = (
	on: readonly BalanceRun[],
	off: readonly BalanceRun[],
	nfl: NflReference,
): GateRow[] => [
	nflRow(
		"nflSpread",
		"the feature does not move the win spread away from the NFL",
		winSpreadSamples(on),
		winSpreadSamples(off),
		nfl.winSpread,
	),
	nflRow(
		"nflPersistence",
		"the feature does not move persistence away from the NFL",
		persistenceSamples(on),
		persistenceSamples(off),
		nfl.winPersistence,
	),
];

const archetypeByTid = (run: BalanceRun) =>
	new Map(run.gms.map((gm) => [gm.tid, gm.archetype]));

const ARCHETYPES = [
	"gambler",
	"draftBuilder",
	"accountant",
	"traditionalist",
	"opportunist",
];

const meanWonByTid = (run: BalanceRun) => {
	const byTid = new Map<number, number[]>();
	for (const row of run.teamSeasons) {
		byTid.set(row.tid, [...(byTid.get(row.tid) ?? []), row.won]);
	}
	return new Map([...byTid].map(([tid, wins]) => [tid, mean(wins)]));
};

const archetypeDeltas = (
	on: readonly BalanceRun[],
	off: readonly BalanceRun[],
) => {
	const deltas = new Map<string, number[]>();
	for (const run of on) {
		const control = off.find((other) => other.seed === run.seed);
		if (!control) {
			continue;
		}
		const treated = meanWonByTid(run);
		const baseline = meanWonByTid(control);
		for (const [tid, archetype] of archetypeByTid(run)) {
			const [a, b] = [treated.get(tid), baseline.get(tid)];
			if (a !== undefined && b !== undefined) {
				deltas.set(archetype, [...(deltas.get(archetype) ?? []), a - b]);
			}
		}
	}
	return deltas;
};

const teamSeasonsOf = (runs: readonly BalanceRun[], archetype: string) =>
	runs.flatMap((run) => {
		const tids = new Set(
			[...archetypeByTid(run)]
				.filter(([, a]) => a === archetype)
				.map(([tid]) => tid),
		);
		return run.teamSeasons.filter((row) => tids.has(row.tid));
	});

const evaluateDominance = (
	on: readonly BalanceRun[],
	off: readonly BalanceRun[],
): GateRow[] => {
	const m = BALANCE_MARGINS;
	const deltas = archetypeDeltas(on, off);
	const leagueSeasons = on.reduce(
		(total, run) => total + seasonsOf(run).length,
		0,
	);
	const maxTitles = binomialUpper(leagueSeasons, m.titleShare, m.titleAlpha);
	const allRows = on.flatMap((run) => run.teamSeasons);
	const leaguePlayoffRate =
		allRows.filter((r) => r.madePlayoffs).length / allRows.length;
	return ARCHETYPES.flatMap((archetype) => {
		const own = teamSeasonsOf(on, archetype);
		const delta = mean(deltas.get(archetype) ?? [Number.NaN]);
		const titles = own.filter((row) => row.wonTitle).length;
		const rate = own.filter((row) => row.madePlayoffs).length / own.length;
		return [
			{
				id: `${archetype}:wins`,
				statement: `${archetype} win delta against feature off`,
				pass: Math.abs(delta) <= m.archetypeWinDelta,
				detail: `delta ${fmt(delta)} n ${deltas.get(archetype)?.length ?? 0} limit ${m.archetypeWinDelta}`,
			},
			{
				id: `${archetype}:titles`,
				statement: `${archetype} titles`,
				pass: titles <= maxTitles,
				detail: `titles ${titles} limit ${maxTitles} over ${leagueSeasons} league seasons`,
			},
			{
				id: `${archetype}:playoffs`,
				statement: `${archetype} playoff rate`,
				pass: Math.abs(rate - leaguePlayoffRate) <= m.playoffRateGap,
				detail: `rate ${fmt(rate)} league ${fmt(leaguePlayoffRate)} gap limit ${m.playoffRateGap}`,
			},
		];
	});
};

type EventSample = { season: number; value: number };

// One value per league season, the mean over everything every team did that season
const eventMeans = (
	runs: readonly BalanceRun[],
	pick: (run: BalanceRun) => EventSample[],
) =>
	runs.flatMap((run) => {
		const bySeason = new Map<number, number[]>();
		for (const { season, value } of pick(run)) {
			bySeason.set(season, [...(bySeason.get(season) ?? []), value]);
		}
		return [...bySeason.values()].map(mean);
	});

// Why this is not an eventMeans row. A GM who signs short deals signs again sooner, so a mean over events weights the short dealing GMs by how often they re-sign, and a trait shift that is exactly odd still shows as a lower league mean (-0.14 on the nominal shift in calibration, against -0.075 per GM). The mean of each GM's own mean counts every GM once.
const perGmMeans = (
	runs: readonly BalanceRun[],
	pick: (run: BalanceRun) => SigningRow[],
) =>
	runs.flatMap((run) => {
		const events = pick(run);
		return run.gms.flatMap((gm) => {
			const own = events.filter((event) => event.tid === gm.tid);
			return own.length === 0 ? [] : [mean(own.map((event) => event.years))];
		});
	});

type DecisionRow = {
	id: string;
	statement: string;
	margin: Margin;
	samples: (runs: readonly BalanceRun[]) => number[];
};

const perSeasonRow = (
	id: string,
	statement: string,
	margin: Margin,
	pick: (run: BalanceRun) => EventSample[],
): DecisionRow => ({
	id,
	statement,
	margin,
	samples: (runs) => eventMeans(runs, pick),
});

const decisionRows: DecisionRow[] = [
	perSeasonRow(
		"draftAge",
		"mean age of the players drafted",
		BALANCE_MARGINS.draftAge,
		(run) =>
			run.decisions.drafts.map((d) => ({ season: d.season, value: d.age })),
	),
	perSeasonRow(
		"signingAge",
		"mean age of free agent signings",
		BALANCE_MARGINS.signingAge,
		(run) =>
			run.decisions.signings.map((d) => ({ season: d.season, value: d.age })),
	),
	perSeasonRow(
		"contractYears",
		"mean contract years of free agent signings",
		BALANCE_MARGINS.contractYears,
		(run) =>
			run.decisions.signings.map((d) => ({ season: d.season, value: d.years })),
	),
	{
		id: "reSignYears",
		statement: "mean of each GM's mean contract years of re-signings",
		margin: BALANCE_MARGINS.reSignYears,
		samples: (runs) => perGmMeans(runs, (run) => run.decisions.reSigns),
	},
];

const evaluateDecisionMetrics = (
	on: readonly BalanceRun[],
	off: readonly BalanceRun[],
): GateRow[] =>
	decisionRows.map(({ id, statement, margin, samples }) =>
		equivalenceRow(id, statement, samples(on), samples(off), margin),
	);

export type BalanceLimits = { minContract: number; minRosterSize: number };

const allTeamSeasons = (runs: readonly BalanceRun[]) =>
	runs.flatMap((run) => run.teamSeasons);

const rawOverCapCount = (runs: readonly BalanceRun[]) =>
	allTeamSeasons(runs).filter((row) => row.capRoom < 0).length;

const overCapCount = (runs: readonly BalanceRun[]) =>
	allTeamSeasons(runs).filter((row) => row.capRoom + row.rookiePayroll < 0)
		.length;

const shortRosterCount = (runs: readonly BalanceRun[], minRosterSize: number) =>
	allTeamSeasons(runs).filter((row) => row.rosterSize < minRosterSize).length;

const capDetail = (runs: readonly BalanceRun[]) =>
	`${overCapCount(runs)} of ${allTeamSeasons(runs).length} team seasons above the cap, rookie contracts excluded (${rawOverCapCount(runs)} with them)`;

const rosterDetail = (runs: readonly BalanceRun[], minRosterSize: number) =>
	`${shortRosterCount(runs, minRosterSize)} of ${allTeamSeasons(runs).length} team seasons below ${minRosterSize} players`;

// No tolerance. A hard cap league never ends a season above the cap, and every roster reaches the minimum.
const evaluateHardChecks = (
	on: readonly BalanceRun[],
	off: readonly BalanceRun[],
	{ minRosterSize }: BalanceLimits,
): GateRow[] => [
	{
		id: "overCap",
		statement: "no team ends a season above the cap",
		pass: overCapCount(on) === 0,
		detail: `drawn ${capDetail(on)}, off ${capDetail(off)}`,
	},
	{
		id: "shortRoster",
		statement: "no team ends a season below the minimum roster",
		pass: shortRosterCount(on, minRosterSize) === 0,
		detail: `drawn ${rosterDetail(on, minRosterSize)}, off ${rosterDetail(off, minRosterSize)}`,
	},
];

export const evaluateBalance = (
	on: readonly BalanceRun[],
	off: readonly BalanceRun[],
	nfl: NflReference,
	limits: BalanceLimits,
) => [
	...evaluateLeagueMetrics(on, off, limits.minContract),
	...evaluateDecisionMetrics(on, off),
	...evaluateHardChecks(on, off, limits),
	...evaluateNfl(on, off, nfl),
	...evaluateDominance(on, off),
];

// In the extreme mode even tids play every trait at its high end and odd tids at its low end, so there is no neutral team to compare with. The control is the feature off league of the same seed, over the seasons the extreme run played.
const isHighSide = (tid: number) => tid % 2 === 0;

const sideWinDelta = (
	extreme: readonly BalanceRun[],
	off: readonly BalanceRun[],
	high: boolean,
) => {
	const deltas = extreme.flatMap((run) => {
		const control = off.find((other) => other.seed === run.seed);
		if (!control) {
			return [];
		}
		const seasons = new Set(run.teamSeasons.map((row) => row.season));
		const winsOf = (source: BalanceRun) =>
			source.teamSeasons
				.filter((row) => seasons.has(row.season))
				.filter((row) => isHighSide(row.tid) === high && row.tid !== 0)
				.map((row) => row.won);
		return [mean(winsOf(run)) - mean(winsOf(control))];
	});
	return deltas.length === 0 ? Number.NaN : mean(deltas);
};

const stressWinsRow = (
	extreme: readonly BalanceRun[],
	off: readonly BalanceRun[],
	high: boolean,
): GateRow => {
	const delta = sideWinDelta(extreme, off, high);
	const limit = BALANCE_MARGINS.stressWinDelta;
	const side = high ? "high" : "low";
	return {
		id: `stress:wins:${side}`,
		statement: `the ${side} extreme side stays within ${limit} wins a season of the feature off league`,
		pass: Math.abs(delta) <= limit,
		detail: `delta ${fmt(delta)} limit ${limit} over ${extreme.length} leagues`,
	};
};

export const evaluateStress = (
	extreme: readonly BalanceRun[],
	off: readonly BalanceRun[],
	{ minRosterSize }: BalanceLimits,
): GateRow[] => [
	{
		id: "stress:overCap",
		statement: "no extreme team ends a season above the cap",
		pass: overCapCount(extreme) === 0,
		detail: capDetail(extreme),
	},
	{
		id: "stress:shortRoster",
		statement: "no extreme team ends a season below the minimum roster",
		pass: shortRosterCount(extreme, minRosterSize) === 0,
		detail: rosterDetail(extreme, minRosterSize),
	},
	stressWinsRow(extreme, off, true),
	stressWinsRow(extreme, off, false),
];
