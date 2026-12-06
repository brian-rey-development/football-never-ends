import { makeSeededRandom } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import { DEFENSE_FIT } from "../generated/defenseFit.ts";
import { DEFENSE_CLASS_COUNT, defenseClass } from "./defenseClasses.ts";
import {
	BLITZ_SHARE,
	calledSackChance,
	callPassEffect,
	callRunShift,
	callSackFactor,
	drawDefensiveCall,
	NEUTRAL_DEFENSE_LEAN,
	TWO_HIGH_SHARE,
	type DefenseLean,
	type DefensiveCall,
} from "./defensiveCall.ts";
import { frontRunShares, meanFrontShift } from "./defenseFront.ts";
import { MAX_SACK_PROB, NO_STATE_EFFECT } from "./passModel.ts";
import { runClass } from "./runClasses.ts";
import { drawRunYards, RUN_NEUTRAL } from "./runModel.ts";

const DRAWS = 100_000;
const SEED = 4242;
const STANDARD_ERRORS = 4;
const OPEN_FIELD = 60;
const STUFFED = 0;
const BREAKAWAY = 2;

// A down and distance inside each defense class
const SITUATIONS: readonly [number, number][] = [
	[1, 10],
	[2, 4],
	[2, 9],
	[3, 1],
	[3, 5],
	[3, 11],
];

const THREE_FOUR: DefenseLean = { blitz: 0.6, front: 0, twoHigh: -0.1 };
const FOUR_THREE: DefenseLean = { blitz: -0.3, front: -0.5, twoHigh: -0.4 };
const NICKEL: DefenseLean = { blitz: -0.3, front: 0.5, twoHigh: 0.5 };

const drawCalls = (down: number, toGo: number, lean: DefenseLean) => {
	const rng = makeSeededRandom(SEED);
	return Array.from({ length: DRAWS }, () =>
		drawDefensiveCall(down, toGo, lean, rng),
	);
};

const meanOf = (
	calls: readonly DefensiveCall[],
	f: (c: DefensiveCall) => number,
) => calls.reduce((sum, c) => sum + f(c), 0) / calls.length;

const shareSe = (p: number) => Math.sqrt((p * (1 - p)) / DRAWS);

const sdOf = (
	calls: readonly DefensiveCall[],
	f: (c: DefensiveCall) => number,
) => {
	const m = meanOf(calls, f);
	return Math.sqrt(meanOf(calls, (c) => (f(c) - m) ** 2));
};

const assertMean = (
	calls: readonly DefensiveCall[],
	f: (c: DefensiveCall) => number,
	target: number,
	label: string,
) => {
	const tolerance = (STANDARD_ERRORS * sdOf(calls, f)) / Math.sqrt(DRAWS);
	assert.approximately(meanOf(calls, f), target, tolerance + 1e-9, label);
};

describe("defenseClass", () => {
	test("each situation of the table falls in its own class", () => {
		assert.deepEqual(
			SITUATIONS.map(([down, toGo]) => defenseClass(down, toGo)),
			Array.from({ length: DEFENSE_CLASS_COUNT }, (_, i) => i),
		);
	});

	test("the fit has one value per class", () => {
		assert.lengthOf(DEFENSE_FIT.sackRatio, DEFENSE_CLASS_COUNT);
		assert.lengthOf(DEFENSE_FIT.frontCenter, DEFENSE_CLASS_COUNT);
	});
});

describe("calledSackChance", () => {
	const blitz: DefensiveCall = {
		situation: 5,
		front: "light",
		shell: "oneHigh",
		blitz: true,
	};

	test("never lifts a chance past the cap and keeps a pinned one where it is", () => {
		assert.strictEqual(calledSackChance(0.45, blitz), MAX_SACK_PROB);
		assert.strictEqual(calledSackChance(1, blitz), 1);
		assert.strictEqual(calledSackChance(0, blitz), 0);
		assert.approximately(
			calledSackChance(0.05, blitz),
			0.05 * callSackFactor(blitz),
			1e-12,
		);
	});
});

describe("frontRunShares", () => {
	test("shares sum to one and a lighter mix trades stuffed carries for breakaways", () => {
		const heavy = frontRunShares(-2, 0, DEFENSE_FIT.frontSpread);
		const light = frontRunShares(2, 0, DEFENSE_FIT.frontSpread);
		for (const s of [heavy, light]) {
			assert.approximately(s.stuffed + s.normal + s.breakaway, 1, 1e-12);
		}
		assert.isAbove(heavy.stuffed, light.stuffed);
		assert.isBelow(heavy.breakaway, light.breakaway);
	});
});

describe("drawDefensiveCall with the league's mix", () => {
	test("blitzes and two-high shells come at the league share in every class", () => {
		for (const [down, toGo] of SITUATIONS) {
			const calls = drawCalls(down, toGo, NEUTRAL_DEFENSE_LEAN);
			const blitz = meanOf(calls, (c) => Number(c.blitz));
			const twoHigh = meanOf(calls, (c) => Number(c.shell === "twoHigh"));
			const label = `${down} and ${toGo}`;
			assert.approximately(
				blitz,
				BLITZ_SHARE,
				STANDARD_ERRORS * shareSe(BLITZ_SHARE),
				label,
			);
			assert.approximately(
				twoHigh,
				TWO_HIGH_SHARE,
				STANDARD_ERRORS * shareSe(TWO_HIGH_SHARE),
				label,
			);
		}
	});

	test("the sack factor averages the fitted NFL ratio of the class", () => {
		for (const [down, toGo] of SITUATIONS) {
			const c = defenseClass(down, toGo);
			const calls = drawCalls(down, toGo, NEUTRAL_DEFENSE_LEAN);
			assertMean(
				calls,
				callSackFactor,
				DEFENSE_FIT.sackRatio[c]!,
				`class ${c}`,
			);
		}
	});

	test("the fronts average the fitted run shift in the open field and nothing inside the 20", () => {
		for (const [down, toGo] of SITUATIONS) {
			const c = defenseClass(down, toGo);
			const calls = drawCalls(down, toGo, NEUTRAL_DEFENSE_LEAN);
			assertMean(
				calls,
				(call) => callRunShift(call, false),
				meanFrontShift(DEFENSE_FIT.frontCenter[c]!, DEFENSE_FIT.frontSpread),
				`field ${c}`,
			);
			assertMean(calls, (call) => callRunShift(call, true), 0, `goal ${c}`);
		}
	});

	test("the pass shifts add nothing to the fitted air yards and yards after the catch", () => {
		const calls = drawCalls(1, 10, NEUTRAL_DEFENSE_LEAN);
		const effects = calls.map((call) => callPassEffect(NO_STATE_EFFECT, call));
		const air = effects.map((e) => e.airShift);
		const yac = effects.map((e) => e.yacShift);
		const tolerance = (xs: number[]) =>
			(STANDARD_ERRORS *
				Math.sqrt(xs.reduce((s, x) => s + x * x, 0) / xs.length)) /
			Math.sqrt(xs.length);
		assert.approximately(
			air.reduce((a, b) => a + b, 0) / DRAWS,
			0,
			tolerance(air),
		);
		assert.approximately(
			yac.reduce((a, b) => a + b, 0) / DRAWS,
			0,
			tolerance(yac),
		);
	});

	test("short yardage stuffs more carries and long yardage breaks more than first down", () => {
		const share = (down: number, toGo: number, kind: number) => {
			const calls = drawCalls(down, toGo, NEUTRAL_DEFENSE_LEAN);
			const rng = makeSeededRandom(SEED + 1);
			const carries = calls.map((call) =>
				drawRunYards(
					{
						yardsToGoal: OPEN_FIELD,
						runnerRushing: RUN_NEUTRAL.runnerRushing,
						blocking: RUN_NEUTRAL.matchup,
						defense: 1,
						frontShift: callRunShift(call, false),
					},
					rng,
				),
			);
			return carries.filter((y) => runClass(y) === kind).length / DRAWS;
		};
		assert.isAbove(share(3, 1, STUFFED), share(1, 10, STUFFED) + 0.03);
		assert.isAbove(share(3, 11, BREAKAWAY), share(1, 10, BREAKAWAY) + 0.03);
	});
});

describe("a coordinator's scheme", () => {
	const sackMean = (lean: DefenseLean) =>
		meanOf(drawCalls(3, 8, lean), callSackFactor);
	const runMean = (lean: DefenseLean) =>
		meanOf(drawCalls(1, 10, lean), (c) => callRunShift(c, false));
	const airMean = (lean: DefenseLean) =>
		meanOf(
			drawCalls(1, 10, lean),
			(c) => callPassEffect(NO_STATE_EFFECT, c).airShift,
		);
	const blitzMean = (lean: DefenseLean) =>
		meanOf(drawCalls(3, 8, lean), (c) => Number(c.blitz));

	test("a 3-4 blitzes more and sacks more than a 4-3 or a nickel defense", () => {
		assert.isAbove(blitzMean(THREE_FOUR), blitzMean(FOUR_THREE) + 0.15);
		assert.isAbove(sackMean(THREE_FOUR), sackMean(FOUR_THREE) * 1.04);
		assert.isAbove(sackMean(THREE_FOUR), sackMean(NICKEL) * 1.04);
	});

	test("a 4-3 front gives up fewer run yards than a nickel front", () => {
		assert.isBelow(runMean(FOUR_THREE), runMean(NICKEL) - 0.06);
	});

	test("a nickel defense's two-high shells take away depth that a 4-3 gives up", () => {
		assert.isBelow(airMean(NICKEL), airMean(FOUR_THREE) - 0.06);
	});
});
