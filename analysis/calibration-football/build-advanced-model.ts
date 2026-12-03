import { fileURLToPath } from "node:url";
import {
	ADVANCED_COLUMNS,
	fieldGoalSample,
	isRegularSeason,
	passSample,
	playEpa,
	type AdvancedSample,
} from "./advancedRows.ts";
import {
	generatedHeader,
	generatedOutput,
	writeGenerated,
} from "./generated.ts";
import { fitLogistic, predict } from "./logistic.ts";
import { brier, logLoss } from "./matchWinFit.ts";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";

const OUTPUT = generatedOutput("advancedModel.ts");
const HOLDOUT_SEASON = 2025;
const FIT_OPTIONS = { ridge: 1e-3, maxIterations: 50, tolerance: 1e-9 };
const COEFFICIENT_DECIMALS = 6;
const METRIC_DECIMALS = 4;

type EpaTotals = { n: number; sum: number };
type Samples = {
	pass: AdvancedSample[];
	fieldGoal: AdvancedSample[];
	dropback: EpaTotals;
	run: EpaTotals;
};

const readSamples = async (): Promise<Samples> => {
	const samples: Samples = {
		pass: [],
		fieldGoal: [],
		dropback: { n: 0, sum: 0 },
		run: { n: 0, sum: 0 },
	};
	for (const season of SEASONS) {
		for await (const r of readNflRows(seasonPath(season), ADVANCED_COLUMNS)) {
			if (!isRegularSeason(r)) {
				continue;
			}
			const pass = passSample(r, season);
			const fieldGoal = fieldGoalSample(r, season);
			if (pass) {
				samples.pass.push(pass);
			}
			if (fieldGoal) {
				samples.fieldGoal.push(fieldGoal);
			}
			const play = playEpa(r);
			if (play) {
				samples[play.kind].n += 1;
				samples[play.kind].sum += play.epa;
			}
		}
	}
	return samples;
};

const fit = (samples: readonly AdvancedSample[]) =>
	fitLogistic(samples, FIT_OPTIONS).map((b) =>
		Number(b.toFixed(COEFFICIENT_DECIMALS)),
	);

const baseRate = (samples: readonly AdvancedSample[]) =>
	samples.reduce((t, s) => t + s.y, 0) / samples.length;

const metricLine = (name: string, scored: { p: number; won: boolean }[]) =>
	`${name.padEnd(12)} brier ${brier(scored).toFixed(METRIC_DECIMALS)}  log loss ${logLoss(scored).toFixed(METRIC_DECIMALS)}`;

// The holdout season stays out of the fit, so its scores are out of sample; the base rate is the no-skill reference
const validate = (name: string, samples: readonly AdvancedSample[]) => {
	const train = samples.filter((s) => s.season !== HOLDOUT_SEASON);
	const holdout = samples.filter((s) => s.season === HOLDOUT_SEASON);
	const beta = fit(train);
	const rate = baseRate(train);
	console.log(`${name}: ${train.length} train, ${holdout.length} holdout`);
	console.log(
		metricLine(
			"this model",
			holdout.map((s) => ({ p: predict(beta, s.x), won: s.y === 1 })),
		),
	);
	console.log(
		metricLine(
			"base rate",
			holdout.map((s) => ({ p: rate, won: s.y === 1 })),
		),
	);
};

const meanEpa = ({ n, sum }: EpaTotals) =>
	Number((sum / n).toFixed(METRIC_DECIMALS));

const render = async (
	completion: readonly number[],
	fieldGoal: readonly number[],
	samples: Samples,
) => `${await generatedHeader("build-advanced-model.ts")}
// Logistic regression of a completion on aimed regular season passes, fit by Newton iterations. The terms are in the order of completionFeatures in features.ts.
export const COMPLETION_COEFFICIENTS = ${JSON.stringify(completion)};

// Logistic regression of a made field goal on regular season tries, blocked ones counted as misses. The terms are in the order of fieldGoalFeatures in features.ts.
export const FIELD_GOAL_COEFFICIENTS = ${JSON.stringify(fieldGoal)};

// Mean nflverse EPA per dropback and per designed run over the same regular seasons, the reference the realism report compares the engine with
export const NFL_EPA_PER_DROPBACK = ${meanEpa(samples.dropback)};
export const NFL_EPA_PER_RUN = ${meanEpa(samples.run)};
`;

const main = async () => {
	const samples = await readSamples();
	validate("Completion", samples.pass);
	validate("Field goal", samples.fieldGoal);
	const completion = fit(samples.pass);
	const fieldGoal = fit(samples.fieldGoal);
	console.log(`Completion coefficients ${completion.join(", ")}`);
	console.log(`Field goal coefficients ${fieldGoal.join(", ")}`);
	console.log(
		`NFL EPA per dropback ${meanEpa(samples.dropback)} over ${samples.dropback.n}, per run ${meanEpa(samples.run)} over ${samples.run.n}`,
	);
	await writeGenerated(OUTPUT, await render(completion, fieldGoal, samples));
	console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
};

await main();
