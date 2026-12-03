// Prints two checks of the pass state fit that the generator does not make. First, whether the cells hold from one season to the next, fitting each season's passes with no pull and comparing them with the other two. Second, whether the first half needs deficit cells, by the held-out likelihood of a half fitted with them and without. Run build-yardage-fit.ts first.
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import type { StateAttempt } from "./passStateLikelihoods.ts";
import { PASS_STATE_COLUMNS, toAttempt } from "./passStateRows.ts";
import { chooseAll, crossValidated } from "./passStateStrength.ts";
import {
	halfPooled,
	halfWithDeficitCells,
	heldOutSeasonZ,
	shareBeyond,
} from "./passStateStability.ts";
import type { ComponentName } from "./passStateModel.ts";

const COMPONENTS: ComponentName[] = ["air", "completion", "interception"];
const SCORE_DECIMALS = 1;
const SHARE_DECIMALS = 3;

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

const printSeasonStability = (attempts: readonly StateAttempt[]) => {
	const zs = heldOutSeasonZ(attempts, SEASONS);
	for (const name of ["air shift", "completion", "interception"]) {
		const own = zs.filter((z) => z.name === name);
		const max = Math.max(...own.map((z) => Math.abs(z.z)));
		console.log(
			`${name}: ${own.length} cell comparisons, ${shareBeyond(own).toFixed(SHARE_DECIMALS)} beyond 1.96 (5% expected), largest ${max.toFixed(2)}`,
		);
	}
};

const printDeficitCells = (attempts: readonly StateAttempt[]) => {
	const pooled = halfPooled(attempts);
	const split = halfWithDeficitCells(attempts);
	const strength = chooseAll(attempts).strength;
	for (const name of COMPONENTS) {
		const a = crossValidated(name, pooled, strength);
		const b = crossValidated(name, split, strength);
		console.log(
			`first half ${name}: pooled over deficits ${a.toFixed(SCORE_DECIMALS)}, deficit cells ${b.toFixed(SCORE_DECIMALS)}, difference ${(b - a).toFixed(SCORE_DECIMALS)}`,
		);
	}
	const sizes = [0, 1, 2].map(
		(d) => split.filter((a) => (a.state - 4) % 3 === d).length,
	);
	console.log(`first half passes by deficit cell ${sizes.join(", ")}`);
};

const main = async () => {
	const attempts = await readAttempts();
	printSeasonStability(attempts);
	printDeficitCells(attempts);
};

await main();
