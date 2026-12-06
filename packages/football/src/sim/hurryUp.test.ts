import { assert, describe, test } from "vitest";
import {
	CHASE_PACE,
	CLOCK_KEEPER_PACE,
	HURRY_UP_TIMING,
	STEADY_PACE,
} from "../generated/clockFit.ts";
import {
	chaseSecondsBetweenPlays,
	hurryUpSecondsBetweenPlays,
	hurryUpStaysRunning,
	steadySecondsBetweenPlays,
} from "./hurryUp.ts";

const DRAWS = 2000;

describe("hurry up clock", () => {
	test("a run leaves more time before the snap than a dropback", () => {
		const mean = (isRun: boolean) =>
			Array.from({ length: DRAWS }, () =>
				hurryUpSecondsBetweenPlays(isRun),
			).reduce((a, b) => a + b, 0) / DRAWS;
		assert.isAbove(mean(true), mean(false));
	});

	test("the clock keeps running at the share the fit gives, within the binomial error of the draws", () => {
		const Z = 4;
		const share = (isRun: boolean) =>
			Array.from({ length: DRAWS }, () => hurryUpStaysRunning(isRun)).filter(
				Boolean,
			).length / DRAWS;
		for (const [isRun, { stayRunning }] of [
			[true, HURRY_UP_TIMING.run],
			[false, HURRY_UP_TIMING.dropback],
		] as const) {
			const se = Math.sqrt((stayRunning * (1 - stayRunning)) / DRAWS);
			assert.closeTo(share(isRun), stayRunning, Z * se + 1e-9);
		}
	});
});

describe("steady pace of the offense that leads late", () => {
	const SECONDS_TOLERANCE = 1;

	const mean = (isRun: boolean, keeper: boolean) =>
		Array.from({ length: DRAWS }, () =>
			steadySecondsBetweenPlays(isRun, keeper),
		).reduce((a, b) => a + b, 0) / DRAWS;

	const middleOf = ({
		minSeconds,
		maxSeconds,
	}: {
		minSeconds: number;
		maxSeconds: number;
	}) => (minSeconds + maxSeconds) / 2;

	test("draws a keeper run gap between the fitted bounds, around their middle", () => {
		const { minSeconds, maxSeconds } = CLOCK_KEEPER_PACE.run;
		const gaps = Array.from({ length: DRAWS }, () =>
			steadySecondsBetweenPlays(true, true),
		);
		assert.isAtLeast(Math.min(...gaps), minSeconds);
		assert.isAtMost(Math.max(...gaps), maxSeconds);
		assert.closeTo(
			mean(true, true),
			middleOf(CLOCK_KEEPER_PACE.run),
			SECONDS_TOLERANCE,
		);
	});

	test("lets the play clock run down further than the steady pace of every team", () => {
		assert.closeTo(
			mean(true, false),
			middleOf(STEADY_PACE.run),
			SECONDS_TOLERANCE,
		);
		assert.isAbove(mean(true, true), mean(true, false));
	});
});

describe("pace of the offense that trails in the final period", () => {
	const MANY_DRAWS = 100_000;
	const SECONDS_TOLERANCE = 0.2;
	const TWO_SCORES = 1;
	const LAST_BUCKET = 4;
	const FIRST_BUCKET = 0;

	const draws = (deficit: number, bucket: number) =>
		Array.from({ length: MANY_DRAWS }, () =>
			chaseSecondsBetweenPlays({ deficit, bucket }),
		);

	test("every cell draws a uniform between its fitted bounds with its middle as the mean", () => {
		CHASE_PACE.forEach((row, deficit) =>
			row.forEach(({ minSeconds, maxSeconds }, bucket) => {
				const gaps = draws(deficit, bucket);
				assert.isAtLeast(Math.min(...gaps), minSeconds);
				assert.isAtMost(Math.max(...gaps), maxSeconds);
				assert.closeTo(
					gaps.reduce((a, b) => a + b, 0) / MANY_DRAWS,
					(minSeconds + maxSeconds) / 2,
					SECONDS_TOLERANCE,
				);
			}),
		);
	});

	test("a team down two scores snaps sooner as the clock runs down, and sooner than the steady pace", () => {
		const meanOf = (gaps: readonly number[]) =>
			gaps.reduce((a, b) => a + b, 0) / gaps.length;
		const late = meanOf(draws(TWO_SCORES, LAST_BUCKET));
		assert.isBelow(late, meanOf(draws(TWO_SCORES, FIRST_BUCKET)));
		assert.isBelow(
			late,
			(STEADY_PACE.dropback.minSeconds + STEADY_PACE.dropback.maxSeconds) / 2,
		);
	});

	test("refuses a cell outside the table", () => {
		assert.throws(() => chaseSecondsBetweenPlays({ deficit: 9, bucket: 0 }));
	});
});
