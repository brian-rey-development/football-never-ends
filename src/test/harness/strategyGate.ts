import type { GateRow } from "./effectGate.ts";
import type { BalanceRun, TeamSeasonRow } from "./runResult.ts";
import { binomialUpper, bonferroniZ, mean, pearson, sd } from "./stats.ts";

// The targets were fixed with the task, before any league was played
const STRATEGY_TARGETS = {
	switchRate: { low: 0.1, high: 0.25 },
	spellLength: { low: 3, high: 6 },
	winShareGap: { low: 0.1, high: 0.2 },
	ageGap: { low: 0.7, high: 1.2 },
	rebuildAgeChange: { low: -Infinity, high: -0.5 },
	marketPayroll: { low: 0.01, high: 0.03 },
	overCapShare: { low: 0, high: 0.02 },
	// A third to a half of the league rebuilding once it has settled
	contendingShare: { low: 0.5, high: 0.67 },
} as const;

// Seasons a rebuild is given to make the roster younger
const REBUILD_SEASONS = 3;
// Seasons a strategy needs before the rosters of the two directions can differ
const AGE_GAP_FROM_SEASON = 3;
const MARKET_GROUP = 8;

type Target = { low: number; high: number };

type Row = TeamSeasonRow & Required<Pick<TeamSeasonRow, "strategy">>;

const hasStrategy = (row: TeamSeasonRow): row is Row =>
	row.strategy !== undefined;

const fmt = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : String(x));

const seasonsOf = (run: BalanceRun) =>
	[...new Set(run.teamSeasons.map((row) => row.season))].sort((a, b) => a - b);

const byTeam = (run: BalanceRun) => {
	const teams = new Map<number, Row[]>();
	for (const row of run.teamSeasons.filter(hasStrategy)) {
		teams.set(row.tid, [...(teams.get(row.tid) ?? []), row]);
	}
	return [...teams.values()].map((rows) =>
		rows.toSorted((a, b) => a.season - b.season),
	);
};

const rowsOf = (run: BalanceRun, season: number) =>
	run.teamSeasons.filter(hasStrategy).filter((row) => row.season === season);

const perLeagueSeason = (
	runs: readonly BalanceRun[],
	sample: (rows: Row[], run: BalanceRun, index: number) => number | undefined,
) =>
	runs.flatMap((run) =>
		seasonsOf(run).flatMap((season, index) => {
			const value = sample(rowsOf(run, season), run, index);
			return value === undefined || Number.isNaN(value) ? [] : [value];
		}),
	);

const winShare = (row: TeamSeasonRow) =>
	(row.won + row.tied / 2) / (row.won + row.lost + row.tied);

const split = (rows: readonly Row[]) => ({
	contending: rows.filter((row) => row.strategy === "contending"),
	rebuilding: rows.filter((row) => row.strategy === "rebuilding"),
});

// Undefined when a league season has only one direction, so there is no gap to read
const gapOf = (rows: readonly Row[], value: (row: Row) => number) => {
	const { contending, rebuilding } = split(rows);
	return contending.length === 0 || rebuilding.length === 0
		? undefined
		: mean(contending.map(value)) - mean(rebuilding.map(value));
};

// Share of teams whose direction after a season differs from the one after the season before
export const switchRateSamples = (runs: readonly BalanceRun[]) =>
	runs.flatMap((run) => {
		const teams = byTeam(run);
		const seasons = teams[0]?.length ?? 0;
		return Array.from({ length: Math.max(0, seasons - 1) }, (_, i) => {
			const pairs = teams.filter((rows) => rows[i + 1] !== undefined);
			const switched = pairs.filter(
				(rows) => rows[i]!.strategy !== rows[i + 1]!.strategy,
			);
			return switched.length / pairs.length;
		});
	});

// Team seasons a league played for each change of direction. In a league that has settled every change ends one spell, so this is the mean length of a spell, and spells that the end of the league cuts off do not shorten it.
export const spellLengthSamples = (runs: readonly BalanceRun[]) =>
	runs.flatMap((run) => {
		const pairs = byTeam(run).flatMap((rows) =>
			rows.slice(1).map((row, i) => row.strategy !== rows[i]!.strategy),
		);
		const changes = pairs.filter(Boolean).length;
		return changes === 0 ? [] : [pairs.length / changes];
	});

export const winShareGapSamples = (runs: readonly BalanceRun[]) =>
	perLeagueSeason(runs, (rows) => gapOf(rows, winShare));

const withAge = (rows: readonly Row[]) =>
	rows.filter((row) => row.rosterAge !== undefined);

export const ageGapSamples = (runs: readonly BalanceRun[]) =>
	perLeagueSeason(runs, (rows, _run, index) =>
		index < AGE_GAP_FROM_SEASON
			? undefined
			: gapOf(withAge(rows), (row) => row.rosterAge!),
	);

const leagueAge = (run: BalanceRun, season: number) =>
	mean(withAge(rowsOf(run, season)).map((row) => row.rosterAge!));

// Change of a team's roster age against the league over the three offseasons after it turned to rebuilding
export const rebuildAgeChangeSamples = (runs: readonly BalanceRun[]) =>
	runs.flatMap((run) =>
		byTeam(run).flatMap((rows) =>
			rows.flatMap((row, i) => {
				const before = rows[i - 1];
				const after = rows[i + REBUILD_SEASONS - 1];
				const turned =
					before !== undefined &&
					row.strategy === "rebuilding" &&
					before.strategy === "contending";
				if (!turned || after?.rosterAge === undefined) {
					return [];
				}
				return before.rosterAge === undefined
					? []
					: [
							after.rosterAge -
								leagueAge(run, after.season) -
								(before.rosterAge - leagueAge(run, before.season)),
						];
			}),
		),
	);

export const marketPayrollSamples = (runs: readonly BalanceRun[]) =>
	perLeagueSeason(runs, (rows) => {
		const ranked = rows.filter((row) => row.popRank !== undefined);
		const big = ranked.filter((row) => row.popRank! <= MARKET_GROUP);
		const small = ranked.filter(
			(row) => row.popRank! > ranked.length - MARKET_GROUP,
		);
		return big.length === 0 || small.length === 0
			? undefined
			: mean(big.map((row) => row.payroll)) /
					mean(small.map((row) => row.payroll)) -
					1;
	});

const contendingShareOf = (rows: readonly Row[]) =>
	split(rows).contending.length / rows.length;

// Read once the league has left its first seasons, where every team still holds the direction it was created with
export const contendingShareSamples = (runs: readonly BalanceRun[]) =>
	perLeagueSeason(runs, (rows, _run, index) =>
		index < AGE_GAP_FROM_SEASON || rows.length === 0
			? undefined
			: contendingShareOf(rows),
	);

// The mean share of contenders at each season of a league, first season first, which shows a drift to one direction that a mean over seasons would hide
export const contendingShareBySeason = (runs: readonly BalanceRun[]) => {
	const length = Math.max(0, ...runs.map((run) => seasonsOf(run).length));
	return Array.from({ length }, (_, index) =>
		mean(
			runs.flatMap((run) => {
				const season = seasonsOf(run)[index];
				const rows = season === undefined ? [] : rowsOf(run, season);
				return rows.length === 0 ? [] : [contendingShareOf(rows)];
			}),
		),
	);
};

export const overCapSamples = (runs: readonly BalanceRun[]) =>
	perLeagueSeason(
		runs,
		(rows) => rows.filter((row) => row.capRoom < 0).length / rows.length,
	);

// A row passes when its interval reaches the target, so it only fails on a miss that chance does not explain. The detail says whether the estimate itself is inside.
const bandRow = (
	id: string,
	statement: string,
	samples: readonly number[],
	target: Target,
	z: number,
): GateRow => {
	if (samples.length < 2) {
		return {
			id,
			statement,
			pass: true,
			status: "report",
			detail: `${samples.length} samples, too few to read`,
		};
	}
	const center = mean(samples);
	const half = (z * sd(samples)) / Math.sqrt(samples.length);
	const inside = center >= target.low && center <= target.high;
	return {
		id,
		statement,
		pass: center - half <= target.high && center + half >= target.low,
		detail: `${fmt(center)} interval [${fmt(center - half)}, ${fmt(center + half)}] target [${fmt(target.low)}, ${fmt(target.high)}] ${inside ? "inside" : "outside"} n ${samples.length}`,
	};
};

// Before the cap release existed, 1 team season in 1536 reached the preseason without a kicker, punter or quarterback, in 6 leagues of 8 seasons. Free agency does not always fill the spot before the preseason, and the regular season roster check does. The row fails when there are more than that rate explains.
const EMPTY_KEY_BASE_RATE = 1 / 1536;
const EMPTY_KEY_ALPHA = 0.05;

const emptyKeyRow = (runs: readonly BalanceRun[]): GateRow => {
	const rows = runs.flatMap((run) => run.teamSeasons.filter(hasStrategy));
	const empty = rows.filter((row) => (row.emptyKeyPositions ?? 0) > 0).length;
	const limit = binomialUpper(
		rows.length,
		EMPTY_KEY_BASE_RATE,
		EMPTY_KEY_ALPHA,
	);
	return {
		id: "S:emptyKey",
		statement: "teams that reach the preseason with an empty key position",
		pass: empty < limit,
		detail: `${empty} of ${rows.length} team seasons, fails from ${limit} by the rate before`,
	};
};

type SigningStat = { won: number; age: number; amount: number; row: Row };

// One point per team season with a signing: the wins of the season and what the team signed in it
const signingStats = (runs: readonly BalanceRun[]): SigningStat[] =>
	runs.flatMap((run) =>
		run.teamSeasons.filter(hasStrategy).flatMap((row) => {
			const own = run.decisions.signings.filter(
				(signing) => signing.tid === row.tid && signing.season === row.season,
			);
			return own.length === 0
				? []
				: [
						{
							won: row.won,
							age: mean(own.map((signing) => signing.age)),
							amount: mean(own.map((signing) => signing.amount)),
							row,
						},
					];
		}),
	);

const reportRows = (runs: readonly BalanceRun[]): GateRow[] => {
	const stats = signingStats(runs);
	const { contending, rebuilding } = split(stats.map((stat) => stat.row));
	const ageOf = (rows: readonly Row[]) =>
		mean(
			stats.filter((stat) => rows.includes(stat.row)).map((stat) => stat.age),
		);
	const all = runs.flatMap((run) => run.teamSeasons.filter(hasStrategy));
	return [
		{
			id: "S:winsSigningAge",
			statement: "wins of the season against the age of its signings",
			pass: true,
			status: "report",
			detail: `r age ${fmt(
				pearson(
					stats.map((stat) => stat.won),
					stats.map((stat) => stat.age),
				),
			)} r amount ${fmt(
				pearson(
					stats.map((stat) => stat.won),
					stats.map((stat) => stat.amount),
				),
			)} n ${stats.length}`,
		},
		{
			id: "S:signingAge",
			statement: "age of the free agents each direction signs",
			pass: true,
			status: "report",
			detail: `contending ${fmt(ageOf(contending))} rebuilding ${fmt(ageOf(rebuilding))}`,
		},
		{
			id: "S:contendingBySeason",
			statement: "share of teams contending after each season",
			pass: true,
			status: "report",
			detail: contendingShareBySeason(runs)
				.map((share) => share.toFixed(2))
				.join(" "),
		},
		{
			id: "S:rosters",
			statement: "dead money a team carries, and the spread of roster age",
			pass: true,
			status: "report",
			detail: `dead money ${fmt(mean(all.map((row) => row.deadMoney ?? 0)))} roster age sd ${fmt(sd(withAge(all).map((row) => row.rosterAge!)))}`,
		},
	];
};

const BAND_ROWS: {
	id: string;
	statement: string;
	target: Target;
	samples: (runs: readonly BalanceRun[]) => number[];
}[] = [
	{
		id: "S:switchRate",
		statement: "share of teams that change direction in a season",
		target: STRATEGY_TARGETS.switchRate,
		samples: switchRateSamples,
	},
	{
		id: "S:spell",
		statement: "seasons a direction lasts",
		target: STRATEGY_TARGETS.spellLength,
		samples: spellLengthSamples,
	},
	{
		id: "S:winGap",
		statement: "win share of contending teams over rebuilding teams",
		target: STRATEGY_TARGETS.winShareGap,
		samples: winShareGapSamples,
	},
	{
		id: "S:ageGap",
		statement: "roster age of contending teams over rebuilding teams",
		target: STRATEGY_TARGETS.ageGap,
		samples: ageGapSamples,
	},
	{
		id: "S:rebuildAge",
		statement: "roster age change over three seasons of a rebuild",
		target: STRATEGY_TARGETS.rebuildAgeChange,
		samples: rebuildAgeChangeSamples,
	},
	{
		id: "S:marketPayroll",
		statement: "payroll of the 8 largest markets over the 8 smallest",
		target: STRATEGY_TARGETS.marketPayroll,
		samples: marketPayrollSamples,
	},
	{
		id: "S:contendingShare",
		statement: "share of teams contending once the league has settled",
		target: STRATEGY_TARGETS.contendingShare,
		samples: contendingShareSamples,
	},
	{
		id: "S:overCap",
		statement: "share of teams above the cap, rookie contracts included",
		target: STRATEGY_TARGETS.overCapShare,
		samples: overCapSamples,
	},
];

// 95 percent intervals, with the error rate shared by the rows that have one
export const evaluateStrategy = (runs: readonly BalanceRun[]): GateRow[] => {
	const z = bonferroniZ(BAND_ROWS.length);
	return [
		...BAND_ROWS.map(({ id, statement, target, samples }) =>
			bandRow(id, statement, samples(runs), target, z),
		),
		emptyKeyRow(runs),
		...reportRows(runs),
	];
};
