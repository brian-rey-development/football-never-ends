import { assert, describe, test } from "vitest";
import {
	CLOCK_KEEPER_PACE,
	HURRY_UP_TIMING,
	STEADY_PACE,
} from "../generated/clockFit.ts";
import {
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
