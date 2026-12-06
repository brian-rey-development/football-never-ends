import { fileURLToPath } from "node:url";
import {
	BASELINE_SKILL,
	DEFENSE_CLASS_COUNT,
	DEFENSE_CLASS_LABELS,
	defenseClass,
	frontRunShares,
	goalClass,
	meanFrontShift,
	runClass,
	runClassShares,
} from "@fne/football/sim";
import {
	generatedHeader,
	generatedOutput,
	writeGenerated,
} from "./generated.ts";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import { REGULAR_SEASON, isScrimmagePlay } from "./nflRows.ts";
import type { RowReader } from "./rowReader.ts";

// nflverse play-by-play has no blitz, rusher count, box count or coverage shell, those are in the participation and FTN charting files this cache does not hold. What it does have is how the sack rate and the run yards move with down and distance, which is where a defense's call shows, so those are fitted here and the rest of the call stays set by hand in defensiveCall.ts and defenseFront.ts

const OUTPUT = generatedOutput("defenseFit.ts");

const DECIMALS = 3;
const SKILL_RANGE = [-3, 3] as const;
const CENTER_RANGE = [-8, 8] as const;
const SPREAD_RANGE = [0, 1.5] as const;
const SEARCH_STEPS = 200;

const COLUMNS = [
	"season_type",
	"play_type",
	"down",
	"ydstogo",
	"yardline_100",
	"sack",
	"fumble",
	"qb_scramble",
	"qb_kneel",
	"qb_spike",
	"two_point_attempt",
	"yards_gained",
] as const;

type Row = RowReader<(typeof COLUMNS)[number]>;

type ClassCounts = { dropbacks: number; sacks: number; runs: number[] };

const emptyCounts = (): ClassCounts => ({
	dropbacks: 0,
	sacks: 0,
	runs: [0, 0, 0],
});

// The sack the game draws is one the quarterback holds on to, a fumbled one is the aborted dropback the game draws apart
const addDropback = (counts: ClassCounts, row: Row) => {
	counts.dropbacks += 1;
	if (row.flag("sack") && !row.flag("fumble")) {
		counts.sacks += 1;
	}
};

// Inside the 20 the game draws runs from goal line tables, so only open field carries tell the front apart from the field
const addRun = (counts: ClassCounts, row: Row, yardsToGoal: number) => {
	const yds = row.number("yards_gained");
	if (goalClass(yardsToGoal) !== undefined || yds === undefined) {
		return;
	}
	counts.runs[runClass(yds)]! += 1;
};

const countRow = (table: ClassCounts[], row: Row) => {
	const down = row.number("down");
	const toGo = row.number("ydstogo");
	const yardsToGoal = row.number("yardline_100");
	if (
		row.text("season_type") !== REGULAR_SEASON ||
		!isScrimmagePlay(row) ||
		down === undefined ||
		toGo === undefined ||
		yardsToGoal === undefined
	) {
		return;
	}
	const counts = table[defenseClass(down, toGo)]!;
	if (row.text("play_type") === "pass" || row.flag("qb_scramble")) {
		addDropback(counts, row);
	} else {
		addRun(counts, row, yardsToGoal);
	}
};

const readCounts = async () => {
	const table = Array.from({ length: DEFENSE_CLASS_COUNT }, emptyCounts);
	for (const season of SEASONS) {
		for await (const row of readNflRows(seasonPath(season), COLUMNS)) {
			countRow(table, row);
		}
	}
	return table;
};

type Shares = { stuffed: number; normal: number; breakaway: number };

const logLikelihood = (runs: readonly number[], shares: Shares) =>
	runs[0]! * Math.log(shares.stuffed) +
	runs[1]! * Math.log(shares.normal) +
	runs[2]! * Math.log(shares.breakaway);

// The peak of a log-likelihood with one maximum on the range, found by ternary search
const peak = (
	f: (x: number) => number,
	[from, to]: readonly [number, number],
) => {
	let low = from;
	let high = to;
	for (let i = 0; i < SEARCH_STEPS; i += 1) {
		const a = low + (high - low) / 3;
		const b = high - (high - low) / 3;
		if (f(a) < f(b)) {
			low = a;
		} else {
			high = b;
		}
	}
	return (low + high) / 2;
};

// The run skill that gives every open field carry of the NFL its stuffed and breakaway shares with no front, the point the fronts of each class are measured from
const fitAverageSkill = (runs: readonly number[]) =>
	BASELINE_SKILL +
	peak(
		(shift) => logLikelihood(runs, runClassShares(BASELINE_SKILL + shift)),
		SKILL_RANGE,
	);

type FrontFit = { center: number; logLikelihood: number };

const classLogLikelihood =
	(runs: readonly number[], skill: number, spread: number) =>
	(center: number) =>
		logLikelihood(runs, frontRunShares(center, skill, spread));

// The center of the mix of fronts whose carries best explain the class's stuffed, normal and breakaway counts, by maximum likelihood
const fitFrontCenter = (
	runs: readonly number[],
	skill: number,
	spread: number,
): FrontFit => {
	const f = classLogLikelihood(runs, skill, spread);
	const center = peak(f, CENTER_RANGE);
	return { center, logLikelihood: f(center) };
};

// How far apart the fronts are, by maximum likelihood over every class with each class's center at its best. A wider spread reaches the short and long yardage classes, and it also spreads the carries of every class into both ends, which the first and second down carries do not show
const fitFrontSpread = (table: readonly ClassCounts[], skill: number) =>
	peak(
		(spread) =>
			sum(
				table.map((c) => fitFrontCenter(c.runs, skill, spread).logLikelihood),
			),
		SPREAD_RANGE,
	);

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

const round = (x: number) => Number(x.toFixed(DECIMALS));

const allRuns = (table: readonly ClassCounts[]) =>
	[0, 1, 2].map((k) => sum(table.map((c) => c.runs[k]!)));

const fit = (table: readonly ClassCounts[]) => {
	const sackRate =
		sum(table.map((c) => c.sacks)) / sum(table.map((c) => c.dropbacks));
	const skill = fitAverageSkill(allRuns(table));
	const frontSpread = round(fitFrontSpread(table, skill));
	return {
		sackRatio: table.map((c) => round(c.sacks / c.dropbacks / sackRate)),
		frontSpread,
		frontCenter: table.map((c) =>
			round(fitFrontCenter(c.runs, skill, frontSpread).center),
		),
		skill,
	};
};

type Fit = ReturnType<typeof fit>;

const render = async ({
	sackRatio,
	frontSpread,
	frontCenter,
}: Fit) => `${await generatedHeader("build-defense-fit.ts")}

// sackRatio and frontCenter are indexed by defense class, see defenseClasses.ts. sackRatio is the NFL sack rate per dropback of the class over the rate of every dropback. frontSpread is the run skill a light front adds and a heavy one takes away, and frontCenter the center of the class's mix of fronts, see defenseFront.ts, which together give each class its NFL share of stuffed, normal and breakaway open field carries
export const DEFENSE_FIT: {
	sackRatio: readonly number[];
	frontSpread: number;
	frontCenter: readonly number[];
} = ${JSON.stringify({ sackRatio, frontSpread, frontCenter })};
`;

const percent = (x: number) => (100 * x).toFixed(1);

const describeRuns = (runs: readonly number[], shares: Shares) =>
	`stuffed ${percent(runs[0]! / sum(runs))} fitted ${percent(shares.stuffed)}, breakaway ${percent(runs[2]! / sum(runs))} fitted ${percent(shares.breakaway)}`;

const report = (table: readonly ClassCounts[], fitted: Fit) =>
	table.forEach((c, i) =>
		console.log(
			`${DEFENSE_CLASS_LABELS[i]}: ${c.dropbacks} dropbacks, sack ratio ${fitted.sackRatio[i]}; ${sum(c.runs)} open field carries, front center ${fitted.frontCenter[i]} (mean shift ${meanFrontShift(fitted.frontCenter[i]!, fitted.frontSpread).toFixed(3)}), ${describeRuns(c.runs, frontRunShares(fitted.frontCenter[i]!, fitted.skill, fitted.frontSpread))}`,
		),
	);

const main = async () => {
	const table = await readCounts();
	const fitted = fit(table);
	console.log(`Front spread ${fitted.frontSpread}`);
	report(table, fitted);
	await writeGenerated(OUTPUT, await render(fitted));
	console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
};

await main();
