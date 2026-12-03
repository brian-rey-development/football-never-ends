import { fileURLToPath } from "node:url";
import type { EpModel } from "@fne/football";
import {
	generatedHeader,
	generatedOutput,
	writeGenerated,
} from "./generated.ts";
import {
	collectLocations,
	emptyLocationCounts,
	fitLocationRates,
	LOCATION_COLUMNS,
} from "./matchLocations.ts";
import { fitEndOfHalf, fitExpectedPoints } from "./matchEp.ts";
import { MATCH_COLUMNS, matchRows, type MatchRow } from "./matchRows.ts";
import {
	brier,
	calibration,
	fitWinCoefficients,
	logLoss,
	modelScorer,
	scoreWith,
	type Scored,
} from "./matchWinFit.ts";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";

const OUTPUT = generatedOutput("matchModel.ts");
const HOLDOUT_SEASON = 2025;
const LATE_SECONDS = 300;
const METRIC_DECIMALS = 4;
const PERCENT_DECIMALS = 1;
const PERCENT = 100;

const readRows = async () => {
	const rows: MatchRow[] = [];
	for (const season of SEASONS) {
		for await (const row of matchRows(
			readNflRows(seasonPath(season), MATCH_COLUMNS),
			season,
		)) {
			rows.push(row);
		}
	}
	return rows;
};

const readLocations = async () => {
	const counts = emptyLocationCounts();
	for (const season of SEASONS) {
		await collectLocations(
			readNflRows(seasonPath(season), LOCATION_COLUMNS),
			counts,
		);
	}
	return fitLocationRates(counts);
};

const metricLine = (name: string, scored: readonly Scored[]) =>
	`${name.padEnd(12)} brier ${brier(scored).toFixed(METRIC_DECIMALS)}  log loss ${logLoss(scored).toFixed(METRIC_DECIMALS)}`;

const printComparison = (
	title: string,
	rows: readonly MatchRow[],
	ours: Scored[],
) => {
	console.log(`${title}, ${rows.length} snaps`);
	console.log(metricLine("this model", ours));
	console.log(
		metricLine(
			"nflverse wp",
			scoreWith(rows, (r) => r.nflWp),
		),
	);
	console.log(
		metricLine(
			"vegas_wp",
			scoreWith(rows, (r) => r.vegasWp),
		),
	);
};

const printCalibration = (scored: readonly Scored[]) => {
	console.log(
		"Calibration on the holdout, ten bins of predicted win probability",
	);
	for (const b of calibration(scored)) {
		const range = `${(b.low * PERCENT).toFixed(0)}-${(b.high * PERCENT).toFixed(0)}%`;
		console.log(
			`${range.padEnd(8)} n ${String(b.n).padStart(6)}  predicted ${(b.predicted * PERCENT).toFixed(PERCENT_DECIMALS)}%  actual ${(b.actual * PERCENT).toFixed(PERCENT_DECIMALS)}%`,
		);
	}
};

const fitEpModel = (rows: readonly MatchRow[]) => {
	const { table, adjustment } = fitExpectedPoints(rows);
	const late = fitEndOfHalf(rows, table);
	const model: EpModel = { surface: table, endOfHalf: late.tables };
	return { model, adjustment, lateAdjustment: late.adjustment };
};

// The holdout season stays out of both the expected points table and the win fit, so its scores are out of sample
const validate = (rows: readonly MatchRow[]) => {
	const train = rows.filter((r) => r.season !== HOLDOUT_SEASON);
	const holdout = rows.filter((r) => r.season === HOLDOUT_SEASON);
	const { model } = fitEpModel(train);
	const beta = fitWinCoefficients(train, model);
	const score = modelScorer(beta, model);
	console.log(
		`Train seasons ${[...new Set(train.map((r) => r.season))].join(", ")}, holdout ${HOLDOUT_SEASON}`,
	);
	console.log(`Train coefficients ${beta.join(", ")}`);
	printComparison("Holdout", holdout, scoreWith(holdout, score));
	const late = holdout.filter((r) => r.secondsLeft <= LATE_SECONDS);
	printComparison(
		`Holdout, last ${LATE_SECONDS} seconds`,
		late,
		scoreWith(late, score),
	);
	printCalibration(scoreWith(holdout, score));
};

const render = async (
	model: EpModel,
	beta: readonly number[],
	locations: Awaited<ReturnType<typeof readLocations>>,
) => `${await generatedHeader("build-match-model.ts")}
// Expected points of the next score for the offense, by down, yards-to-go bucket (TO_GO_BOUNDS in buckets.ts) and yards to the end zone 1 to 99. Each series is the mean of the nflverse ep column, smoothed along the yard line and forced to fall as the offense backs away from the goal line. nflverse ep is itself a next-score model fit on many seasons, so its cell means are far less noisy than the raw next-score outcomes of three seasons would be.
export const EXPECTED_POINTS = ${JSON.stringify(model.surface)};

// The same table for the plays with little time left in a half, one per END_OF_HALF_KNOT_SECONDS entry (about 8, 23, 45 and 90 half seconds left). Each is the surface plus the mean gap between nflverse ep and the surface at that down and yard line over the plays of the band, smoothed along the yard line and forced to fall again. nflverse ep is time-aware, so this is where it parts from the surface: a drive with seconds left cannot finish as often. Between knots the lookup slides linearly, and from END_OF_HALF_FADE_SECONDS up it is the surface.
export const EXPECTED_POINTS_END_OF_HALF = ${JSON.stringify(model.endOfHalf)};

// Logistic regression on regulation snaps, fit by Newton iterations on the game result from the possession team's side, with the time-aware expected points of the snap in its lead term. The terms are in the order of winFeatures in winFeatures.ts.
export const WIN_COEFFICIENTS = ${JSON.stringify(beta)};

// Chance of a pass going left, middle or right of the field, by air yards bucket (AIR_YARDS_BOUNDS in buckets.ts) and outcome (complete, incomplete, interception)
export const PASS_LOCATION_RATES = ${JSON.stringify(locations.pass)};

// Chance of each lane in RUN_LANES, by run kind (designed run, scramble) and run class (stuffed, normal, breakaway as in runClasses.ts)
export const RUN_LANE_RATES = ${JSON.stringify(locations.run)};
`;

const main = async () => {
	const rows = await readRows();
	console.log(`${rows.length} regulation snaps from ${SEASONS.join(", ")}`);
	validate(rows);
	const { model, adjustment, lateAdjustment } = fitEpModel(rows);
	console.log(
		`Expected points, largest monotone adjustment ${adjustment.toFixed(METRIC_DECIMALS)} points on the surface and ${lateAdjustment.toFixed(METRIC_DECIMALS)} on the end-of-half tables`,
	);
	const beta = fitWinCoefficients(rows, model);
	console.log(`Final coefficients ${beta.join(", ")}`);
	await writeGenerated(
		OUTPUT,
		await render(model, beta, await readLocations()),
	);
	console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
};

await main();
