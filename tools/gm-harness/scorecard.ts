import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { SETTLED_WARMUP, minOf, type Estimates } from "./scorecardMetrics.ts";
import {
	combineLeagues,
	compare,
	fitMargin,
	measureLeague,
	scorecardOf,
	type ScorecardRow,
	type SimRun,
} from "./scorecardSim.ts";

// pnpm gm-harness:scorecard [--dir results] [--out file]
// Reads the feature off leagues of a round and sets league and season level numbers beside the NFL. Play the round first, with --scorecard so the leagues keep the rows this reads:
// pnpm gm-harness --scorecard --modes off --seeds 1-6 --seasons 20 --skip-gates --out tools/gm-harness/results-scorecard
const DEFAULT_DIR = "tools/gm-harness/results-scorecard";
const DEFAULT_OUT = "tools/gm-harness/scorecard.json";
const NFL_PATH = "tools/gm-harness/data/nfl-scorecard.json";
const OFF_RESULT = /^off-\d+\.json$/;
const LABEL_WIDTH = 32;

type Stored = number | null;

type NflFile = {
	retrievedOn: string;
	metrics: Record<string, { value: Stored; se: Stored; n: Stored; df: Stored }>;
};

const flag = (name: string, fallback: string) => {
	const at = process.argv.indexOf(name);
	return at >= 0 ? (process.argv[at + 1] ?? fallback) : fallback;
};

const readRuns = async (dir: string): Promise<SimRun[]> => {
	const names = (await readdir(dir)).filter((n) => OFF_RESULT.test(n)).sort();
	if (names.length === 0) {
		throw new Error(`No off-*.json result files in ${dir}`);
	}
	return Promise.all(
		names.map(
			async (name) =>
				JSON.parse(await readFile(join(dir, name), "utf8")) as SimRun,
		),
	);
};

// JSON has no NaN, so a number that could not be measured is stored as null
const readNfl = async () => {
	const file = JSON.parse(await readFile(NFL_PATH, "utf8")) as NflFile;
	const metrics: Estimates = {};
	for (const [key, { value, se, n, df }] of Object.entries(file.metrics)) {
		metrics[key] = {
			value: value ?? Number.NaN,
			se: se ?? Number.NaN,
			n: n ?? 0,
			df: df ?? Number.NaN,
		};
	}
	return { retrievedOn: file.retrievedOn, metrics };
};

const firstSeasonOf = (runs: readonly SimRun[]) =>
	minOf(runs.flatMap((run) => run.teamSeasons.map((r) => r.season)));

const measure = (runs: readonly SimRun[], firstSeason: number) => {
	const fit = fitMargin(
		runs
			.flatMap((run) => scorecardOf(run).games)
			.filter((game) => game[0] >= firstSeason + SETTLED_WARMUP),
	);
	const leagues = runs.map((run) => measureLeague(run, fit, firstSeason));
	return { fit, sim: combineLeagues(leagues) };
};

const cell = (value: number, digits: number) =>
	Number.isFinite(value) ? value.toFixed(digits) : "n/a";

const seasonsRead = (row: ScorecardRow, seasons: number) =>
	[row.warmup + 1, seasons] as const;

const line = (row: ScorecardRow, seasons: number) => {
	const d = row.digits;
	const rated = row.status !== "info";
	return [
		row.label.padEnd(LABEL_WIDTH),
		`${cell(row.sim, d)} ±${cell(row.simSe, d)}`.padStart(16),
		seasonsRead(row, seasons).join("-").padStart(8),
		cell(row.nfl, d).padStart(8),
		`[${cell(row.nflLow, d)}, ${cell(row.nflHigh, d)}]`.padStart(18),
		(rated ? cell(row.t, 1) : "").padStart(7),
		(rated ? cell(row.critical, 2) : "").padStart(6),
		row.status.padStart(7),
	].join(" ");
};

const header = [
	"metric".padEnd(LABEL_WIDTH),
	"sim ±se".padStart(16),
	"seasons".padStart(8),
	"NFL".padStart(8),
	"NFL 95%".padStart(18),
	"t".padStart(7),
	"crit".padStart(6),
	"status".padStart(7),
].join(" ");

const dir = resolve(flag("--dir", DEFAULT_DIR));
const out = resolve(flag("--out", DEFAULT_OUT));
const runs = await readRuns(dir);
const nfl = await readNfl();
const measured = measure(runs, firstSeasonOf(runs));
const rows = compare(measured.sim, nfl.metrics);
const seasons = new Set(runs[0]?.teamSeasons.map((r) => r.season)).size;
console.log(header);
rows.forEach((row) => console.log(line(row, seasons)));
console.log(
	`${runs.length} leagues of ${seasons} seasons, NFL retrieved ${nfl.retrievedOn}. The seasons column is the seasons of a league a row is read from.`,
);
console.log(
	"A row is low or high when t, the gap over the standard error of the difference, reaches crit, the two sided 95% point of Student's t at the Welch degrees of freedom of the two sides.",
);
console.log(
	`The line of a game is the mean home margin of its season plus the gap between the two teams' mean margins, all without the game itself, on both sides. Posted rows read spread_line in the NFL and ${measured.fit.intercept.toFixed(2)} + ${measured.fit.slope.toFixed(3)} x rating gap in the sim, and have no verdict.`,
);
const report = {
	seeds: runs.map((run) => run.seed),
	seasons,
	marginFit: measured.fit,
	nflRetrievedOn: nfl.retrievedOn,
	rows: rows.map((row) => ({ ...row, seasons: seasonsRead(row, seasons) })),
};
await writeFile(out, `${JSON.stringify(report, null, "\t")}\n`);
console.log(`wrote ${out}`);
