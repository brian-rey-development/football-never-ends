// Writes passStateFit.ts from the cached NFL play-by-play: how the air yards, the completion, the interception and the yards after the catch of a pass change in the last two minutes of the first half and of the game, by the time left and how far the offense trails. The strength each cell is pulled toward its parent with is chosen by held-out likelihood, fitting two seasons and scoring the third in turn. Generator order: build-yardage-fit.ts first, because the shifts are measured against its tables, which leave these passes out. The tables are fitted on all three seasons, so the held-out season's other passes sit in the baseline of every held-out score, but its passes in the last two minutes, the ones scored, do not, so the leave-one-season-out scores are not leaked into by them.
import { fileURLToPath } from "node:url";
import { PASS_STATE_EDGES } from "@fne/football/sim";
import {
	generatedHeader,
	generatedOutput,
	writeGenerated,
} from "./generated.ts";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import { PASS_STATE_COLUMNS, toAttempt } from "./passStateRows.ts";
import { fitStates } from "./passStateModel.ts";
import { chooseAll } from "./passStateStrength.ts";
import type { StateAttempt } from "./passStateLikelihoods.ts";

const OUTPUT = generatedOutput("passStateFit.ts");
const DECIMALS = 3;

const readAttempts = async () => {
	const attempts: StateAttempt[] = [];
	for (const season of SEASONS) {
		for await (const row of readNflRows(
			seasonPath(season),
			PASS_STATE_COLUMNS,
		)) {
			const attempt = toAttempt(row, season);
			if (attempt) {
				attempts.push(attempt);
			}
		}
	}
	return attempts;
};

const round = (x: number) => Number(x.toFixed(DECIMALS));

const render = async (attempts: readonly StateAttempt[]) => {
	const { strength, lines } = chooseAll(attempts);
	const fitted = fitStates(attempts, strength);
	const rows = fitted.map((f) => ({
		n: f.n,
		airShift: round(f.airShift),
		airShiftSe: round(f.airShiftSe),
		airScale: round(f.airScale),
		airLogScaleSe: round(f.airLogScaleSe),
		completionShift: round(f.completionShift),
		completionShiftSe: round(f.completionShiftSe),
		interceptionMultiplier: round(f.interceptionMultiplier),
		interceptionLogSe: round(f.interceptionLogSe),
		yacShift: round(f.yacShift),
		yacShiftSe: round(f.yacShiftSe),
	}));
	return `${await generatedHeader("build-pass-state.ts")}
// Held-out log-likelihood of the passes of each season under the shifts fitted on the other two, summed, for each strength a cell is pulled toward its parent with
${lines.join("\n")}

// The cells in the order of passStateIndexOf in passState.ts, which is the first half's time buckets and then the end of the game's, by time bucket and deficit. airShift is a shift in the log-odds of the air yards quantile and completionShift one in the log-odds of the completion given the air yards, both measured against the tables of yardageFit.ts, which leave these passes out. interceptionMultiplier is a factor on the chance of an interception given the air yards, and yacShift a shift in the log-odds of the yards after the catch quantile. The Se fields are the standard errors of the four, the interception one on the log of the factor. The air shift and the log spread are read from the inverse of their joint 2 by 2 curvature, since they move together, and the others from the curvature of their one parameter, all of the penalized log-likelihood.
/** @internal read by the tests that hold it equal to the rules using it */
export const FITTED_PASS_STATE_EDGES = ${JSON.stringify(PASS_STATE_EDGES)};
export const PASS_STATE_FIT = ${JSON.stringify(rows)};
`;
};

const main = async () => {
	const attempts = await readAttempts();
	console.log(`${attempts.length} passes in the last two minutes of a half`);
	await writeGenerated(OUTPUT, await render(attempts));
	console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
};

await main();
