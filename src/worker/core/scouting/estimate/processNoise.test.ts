import { assert, beforeAll, describe, test } from "vitest";
import { coachingEffect } from "../../../../common/budgetLevels.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import {
	getAgeNoise,
	getInjuryNoise,
	getProcessNoiseTables,
} from "@fne/football/scouting";
import { getEnv, resetG, withSeededRandom } from "../../../../test/helpers.ts";
import { SAMPLING_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import g from "../../../util/g.ts";
import {
	measureAgeNoise,
	measureInjuryNoise,
	MEASURE_LAST_AGE,
	MIN_PLAYERS,
} from "../../../../test/scouting/processNoiseMeasure.ts";

const GENERATE_PLAYERS = 8000;
const GENERATE_INJURIES = 40000;
const CHECK_PLAYERS = 1500;
const CHECK_INJURIES = 10000;
const SEED = 20261203;
const SIGMAS = 3;

// The changes in a season are not normal and the ratings of a player share one base change, so the variance of a group is known to about this much worse than the players alone say
const SPREAD_ALLOWANCE = 1.5;
const ABSOLUTE_TOLERANCE = 0.05;
const GENERATE_TAG = "[process-noise]";
const GENERATE_TIMEOUT_MS = 10 * 60 * 1000;

const tableOfSport = () => getProcessNoiseTables().table;
const injuryOfSport = () => getProcessNoiseTables().injury;
const firstAgeOfSport = () => getProcessNoiseTables().firstAge;

const setup = () => {
	resetG();
	g.setWithoutSavingToDB("season", 2016);
	g.setWithoutSavingToDB("lid", 1);
};

// The injury term of football measured 12 times over 10000 injuries has a spread of 3.7%, and the committed one has 2% of its own, so three of their combined spread is about this
const INJURY_RELATIVE_TOLERANCE = 0.15;

const assertClose = (actual: number, expected: number, label: string) => {
	assert.isAtMost(
		Math.abs(actual - expected),
		Math.max(ABSOLUTE_TOLERANCE, INJURY_RELATIVE_TOLERANCE * expected),
		label,
	);
};

// Both the committed variance and the measured one are estimated from the players of a cohort, the committed one from a larger cohort
const getVarianceTolerance = (variance: number, players: number) =>
	SIGMAS *
	SPREAD_ALLOWANCE *
	variance *
	Math.sqrt((2 / players) * (1 + CHECK_PLAYERS / GENERATE_PLAYERS));

const describeProcessNoise = () => {
	beforeAll(setup);

	describe.skipIf(getEnv("GENERATE_PROCESS_NOISE") === undefined)(
		"generate the process noise table",
		() => {
			test("prints the table", { timeout: GENERATE_TIMEOUT_MS }, async () => {
				const table = await withSeededRandom(SEED, () => ({
					...measureAgeNoise(GENERATE_PLAYERS),
					injury: measureInjuryNoise(GENERATE_INJURIES),
				}));
				console.log(`${GENERATE_TAG} ${JSON.stringify(table)}`);
			});
		},
	);

	describe("the committed process noise table", () => {
		test(
			"matches what the game's own development gives",
			{ timeout: SAMPLING_TIMEOUT_MS },
			async () => {
				const measured = await withSeededRandom(SEED + 1, () =>
					measureAgeNoise(CHECK_PLAYERS),
				);
				const committed = tableOfSport();
				assert.strictEqual(measured.firstAge, firstAgeOfSport());
				for (const ratio of measured.ovrRatios) {
					assert.isAtLeast(
						ratio,
						1,
						"ovr changes at least as much as independent ratings would",
					);
				}
				assert.sameMembers(
					Object.keys(measured.groups),
					Object.keys(committed),
				);
				for (const [group, variances] of Object.entries(measured.groups)) {
					assert.lengthOf(committed[group]!, variances.length, group);
					for (const [i, variance] of variances.entries()) {
						const players = measured.players[group]![i]!;
						if (players >= MIN_PLAYERS) {
							assert.isAtMost(
								Math.abs(committed[group]![i]! - variance),
								Math.max(
									ABSOLUTE_TOLERANCE,
									getVarianceTolerance(variance, players),
								),
								`${group} at age ${measured.firstAge + i}`,
							);
						}
					}
				}
			},
		);

		test("injury terms match the game's injuries", async () => {
			const measured = await withSeededRandom(SEED + 2, () =>
				measureInjuryNoise(CHECK_INJURIES),
			);
			for (const severity of ["minor", "moderate", "significant"] as const) {
				assertClose(injuryOfSport()[severity], measured[severity], severity);
			}
		});

		test("the table covers the measured ages and reads back", () => {
			const committed = tableOfSport();
			const first = firstAgeOfSport();
			for (const [group, variances] of Object.entries(committed)) {
				assert.lengthOf(variances, MEASURE_LAST_AGE - first + 1, group);
				assert.strictEqual(getAgeNoise(group, first), variances[0]);
				assert.strictEqual(getAgeNoise(group, first - 5), variances[0]);
				assert.strictEqual(getAgeNoise(group, 99), variances.at(-1));
			}
			assert.strictEqual(getInjuryNoise("skill", "significant"), 0);
		});
	});
};

describeProcessNoise();

// At 26 an iq rating of a player with a rating over 40 changes by what developSeason draws for it, which is a truncated normal base change (sd 3, between -2 and 3) made bigger by coaching, times a uniform from 0.4 to 1.4, and none of it is limited. The table says it for the skill group, which is mostly iq ratings.
const AGE = 26;
const BASE_SD = 3;
const BASE_LOW = -2;
const BASE_HIGH = 3;
const STEPS = 100_000;
const MEAN_FACTOR = 0.9;
const MEAN_SQUARE_FACTOR = (1.4 ** 3 - 0.4 ** 3) / 3;
const ANALYTIC_TOLERANCE = 0.1;

const baseChangeMoments = () => {
	const coaching = coachingEffect(DEFAULT_LEVEL);
	let weight = 0;
	let sum = 0;
	let sumSquares = 0;
	for (let i = 0; i < STEPS; i++) {
		const x = BASE_LOW + ((i + 0.5) / STEPS) * (BASE_HIGH - BASE_LOW);
		const density = Math.exp(-(x * x) / (2 * BASE_SD * BASE_SD));
		const val = x * (1 + Math.sign(x) * coaching);
		weight += density;
		sum += density * val;
		sumSquares += density * val * val;
	}
	return { mean: sum / weight, meanSquare: sumSquares / weight };
};

test("an uncapped skill rating at 26 changes by the variance its formula gives", () => {
	const { mean, meanSquare } = baseChangeMoments();
	const variance = meanSquare * MEAN_SQUARE_FACTOR - (mean * MEAN_FACTOR) ** 2;
	const table = getAgeNoise("skill", AGE);
	assert.isAtMost(
		Math.abs(table - variance) / variance,
		ANALYTIC_TOLERANCE,
		`table ${table}, formula ${variance}`,
	);
});
