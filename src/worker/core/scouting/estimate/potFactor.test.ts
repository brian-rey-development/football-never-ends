import { assert, describe, test } from "vitest";
import { PLAYER } from "../../../../common/constants.ts";
import {
	SCOUTING_CONSTANTS,
	createErrorSource,
	getRowKey,
	GRID_TOP,
	getSensitivity,
	POT_SHARED_AMPLITUDE,
	createPotErrors,
	getPotFactor,
	getPotVariance,
	POT_VARIANCE_PER_RATING_VARIANCE,
	getRatingKeys,
	getMeasurableMultiplier,
	isExactRating,
} from "@fne/football/scouting";
import { getSdContext } from "./liveEstimator.ts";
import { last } from "@fne/kernel";
import { getEnv, resetG, withSeededRandom } from "../../../../test/helpers.ts";
import { SAMPLING_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import develop from "../../player/develop.ts";
import generate from "../../player/generate.ts";
const SEED = 20240611;
const NUM_PLAYERS = 4000;
const SEASON = 2016;
const OTHER_TID = 5;
const MIN_LEVEL = 1;

const dot = (a: number[], b: number[]) =>
	a.reduce((t, x, k) => t + x * b[k]!, 0);

// The factor of the pot variance and the correlation between two positions' ovr errors, which both follow from how much ovr moves per rating point at each position
const measurePotStats = async (ageAtDraft: number) => {
	resetG();
	let factorSum = 0;
	const byPositionSum: Record<string, { sum: number; count: number }> = {};
	let correlationSum = 0;
	let correlationCount = 0;
	await withSeededRandom(SEED, () => {
		for (let i = 0; i < NUM_PLAYERS; i++) {
			const p = generate(PLAYER.UNDRAFTED, ageAtDraft, SEASON, false);
			develop(p, 0);
			const row = last(p.ratings);
			const keys = getRatingKeys(row).filter((key) => !isExactRating(key));
			const positions = Object.keys(row.ovrs ?? { [row.pos]: 0 });
			const vectors = positions.map((pos) =>
				keys.map(
					(key) =>
						getSensitivity(
							{ ...row, pos },
							key,
							SCOUTING_CONSTANTS.SENSITIVITY_STEP,
						) / Math.sqrt(getMeasurableMultiplier(key)),
				),
			);
			const own = vectors[positions.indexOf(row.pos)]!;
			factorSum += dot(own, own);
			const tally = (byPositionSum[row.pos] ??= { sum: 0, count: 0 });
			tally.sum += dot(own, own);
			tally.count += 1;
			for (const [a, va] of vectors.entries()) {
				for (const vb of vectors.slice(a + 1)) {
					const norm = Math.sqrt(dot(va, va) * dot(vb, vb));
					if (norm > 0) {
						correlationSum += dot(va, vb) / norm;
						correlationCount += 1;
					}
				}
			}
		}
	});
	const byPosition = Object.fromEntries(
		Object.entries(byPositionSum).map(([pos, { sum, count }]) => [
			pos,
			{ factor: sum / count, count },
		]),
	);
	return {
		factor: factorSum / NUM_PLAYERS,
		byPosition,
		amplitude:
			correlationCount > 0 ? Math.sqrt(correlationSum / correlationCount) : 1,
	};
};

const MEASURE_ENV = "MEASURE_POT_FACTOR";
const FACTOR_TOLERANCE = 0.1;
const MIN_POSITION_PLAYERS = 100;
const AMPLITUDE_TOLERANCE = 0.05;

// Run with MEASURE_POT_FACTOR=1 to print the numbers the two constants in pot.ts come from
const describePotFactor = (ageAtDraft: number) => {
	describe("the constants of the potential error", () => {
		test(
			"match what the ovr formula measures",
			{ timeout: SAMPLING_TIMEOUT_MS },
			async () => {
				const { factor, amplitude, byPosition } =
					await measurePotStats(ageAtDraft);
				if (getEnv(MEASURE_ENV) !== undefined) {
					console.log(`[pot] football factor=${factor} amplitude=${amplitude}`);
					console.log(
						`[pot] football byPosition=${JSON.stringify(Object.fromEntries(Object.entries(byPosition).map(([k, v]) => [k, `${v.factor.toFixed(3)}x${v.count}`])))}`,
					);
				}
				assert.closeTo(
					POT_VARIANCE_PER_RATING_VARIANCE.fallback,
					factor,
					factor * FACTOR_TOLERANCE,
				);
				for (const [pos, measured] of Object.entries(byPosition)) {
					if (measured.count >= MIN_POSITION_PLAYERS) {
						assert.closeTo(
							getPotFactor(pos),
							measured.factor,
							measured.factor * FACTOR_TOLERANCE,
							pos,
						);
					}
				}
				assert.closeTo(POT_SHARED_AMPLITUDE, amplitude, AMPLITUDE_TOLERANCE);
			},
		);

		test("never ask the error grid for a variance it does not have, even for the least informed team", () => {
			resetG();
			const p = generate(PLAYER.UNDRAFTED, ageAtDraft, SEASON, false);
			develop(p, 0);
			const player = { ...p, pid: 1, tid: PLAYER.UNDRAFTED };
			const row = last(p.ratings);
			const context = getSdContext(player, OTHER_TID, MIN_LEVEL, "ai");
			const unbounded = 2 * GRID_TOP;
			assert.isAtMost(getPotVariance(unbounded), GRID_TOP);
			assert.isTrue(
				Number.isFinite(
					createPotErrors(
						row,
						context,
						createErrorSource(
							player,
							context.errorTid,
							getRowKey(row),
							context.seed,
						),
						unbounded,
					).own,
				),
			);
		});
	});
};

describePotFactor(19);
describePotFactor(18);
