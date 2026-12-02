import { assert, describe, test } from "vitest";
import { expectedPoints, winProbability } from "./index.ts";
import { nflSecondsLeft } from "./nflSecondsLeft.ts";
import type { Down, WinInput } from "./types.ts";
import { halfSecondsLeft } from "./winFeatures.ts";

const FIRST_AND_TEN = { down: 1 as Down, toGo: 10 };
const OWN_25 = 75;
const GAME_SECONDS = 3600;
const TOLERANCE = 1e-9;

const win = (overrides: Partial<WinInput> = {}): number =>
	winProbability({
		scoreDiff: 0,
		secondsLeft: GAME_SECONDS / 2,
		situation: { ...FIRST_AND_TEN, yardsToGoal: OWN_25 },
		timeoutsOffense: 3,
		timeoutsDefense: 3,
		spread: 0,
		...overrides,
	});

describe("expectedPoints", () => {
	test("rises on every yard toward the end zone on 1st and 10", () => {
		for (let yards = 99; yards > 10; yards -= 1) {
			assert.isAtLeast(
				expectedPoints({ ...FIRST_AND_TEN, yardsToGoal: yards - 1 }),
				expectedPoints({ ...FIRST_AND_TEN, yardsToGoal: yards }),
				`yards to end zone ${yards}`,
			);
		}
	});

	test("never rises backing away from the goal line in any down and distance", () => {
		for (const down of [1, 2, 3, 4] as Down[]) {
			for (const toGo of [1, 2, 3, 5, 7, 10, 14, 20]) {
				for (let yards = toGo; yards < 99; yards += 1) {
					const near = expectedPoints({ down, toGo, yardsToGoal: yards });
					const far = expectedPoints({ down, toGo, yardsToGoal: yards + 1 });
					assert.isAtLeast(near, far, `${down} and ${toGo} at ${yards}`);
				}
			}
		}
	});

	test("1st and 10 at the own 25 is worth about a point", () => {
		const ep = expectedPoints({ ...FIRST_AND_TEN, yardsToGoal: OWN_25 });
		assert.isAbove(ep, 0.5);
		assert.isBelow(ep, 1.2);
	});

	test("a first down inside the 5 is worth well over a point more than midfield and under a touchdown", () => {
		const redZone = expectedPoints({ down: 1, toGo: 5, yardsToGoal: 5 });
		const midfield = expectedPoints({ ...FIRST_AND_TEN, yardsToGoal: 50 });
		assert.isAbove(redZone, midfield + 1.5);
		assert.isBelow(redZone, 7);
	});

	test("a distance past the goal line is read as goal to go", () => {
		const long = expectedPoints({ down: 2, toGo: 30, yardsToGoal: 4 });
		const goalToGo = expectedPoints({ down: 2, toGo: 4, yardsToGoal: 4 });
		assert.strictEqual(long, goalToGo);
	});

	test("with the clock left out or a half far from over it is the same number", () => {
		for (const yardsToGoal of [90, 75, 50, 20, 5]) {
			const bare = expectedPoints({ ...FIRST_AND_TEN, yardsToGoal });
			for (const left of [180, 600, 1800]) {
				const timed = {
					...FIRST_AND_TEN,
					yardsToGoal,
					halfSecondsLeft: left,
				};
				assert.strictEqual(expectedPoints(timed), bare);
			}
		}
	});

	test("the ball at the own 25 is worth almost nothing with five seconds left in a half", () => {
		const timed = expectedPoints({
			...FIRST_AND_TEN,
			yardsToGoal: OWN_25,
			halfSecondsLeft: 5,
		});
		assert.isBelow(timed, 0.3);
		assert.isAbove(timed, -0.5);
	});

	test("a drive loses value as the half runs out", () => {
		const at = (halfSecondsLeft: number) =>
			expectedPoints({
				...FIRST_AND_TEN,
				yardsToGoal: OWN_25,
				halfSecondsLeft,
			});
		const left = [5, 20, 45, 100, 150, 200];
		const values = left.map(at);
		assert.deepStrictEqual(
			values,
			[...values].sort((a, b) => a - b),
		);
	});

	test("slides from second to second and does not jump at a band edge", () => {
		for (const yardsToGoal of [75, 40, 12]) {
			for (let left = 1; left < 200; left += 1) {
				const step = Math.abs(
					expectedPoints({
						...FIRST_AND_TEN,
						yardsToGoal,
						halfSecondsLeft: left,
					}) -
						expectedPoints({
							...FIRST_AND_TEN,
							yardsToGoal,
							halfSecondsLeft: left + 1,
						}),
				);
				assert.isBelow(step, 0.1, `${yardsToGoal} yards at ${left} seconds`);
			}
		}
	});

	test("still rises on every yard toward the end zone with little time left", () => {
		for (const halfSecondsLeft of [3, 8, 15, 23, 40, 70, 100, 150]) {
			for (const down of [1, 2, 3, 4] as Down[]) {
				for (const toGo of [1, 5, 10, 15]) {
					for (let yards = toGo; yards < 99; yards += 1) {
						const near = expectedPoints({
							down,
							toGo,
							yardsToGoal: yards,
							halfSecondsLeft,
						});
						const far = expectedPoints({
							down,
							toGo,
							yardsToGoal: yards + 1,
							halfSecondsLeft,
						});
						assert.isAtLeast(
							near + TOLERANCE,
							far,
							`${down} and ${toGo} at ${yards}, ${halfSecondsLeft}s`,
						);
					}
				}
			}
		}
	});

	test("an out of range yard line is read as the nearest real one", () => {
		const first = { ...FIRST_AND_TEN, yardsToGoal: 99 };
		assert.strictEqual(
			expectedPoints({ ...first, yardsToGoal: 120 }),
			expectedPoints(first),
		);
	});
});

describe("winProbability", () => {
	test("rises with the lead", () => {
		const leads = [-14, -7, -3, 0, 3, 7, 14].map((scoreDiff) =>
			win({ scoreDiff }),
		);
		assert.deepStrictEqual(
			leads,
			[...leads].sort((a, b) => a - b),
		);
	});

	test("rises with the spread", () => {
		const spreads = [-10, -3, 0, 3, 10].map((spread) =>
			win({ spread, secondsLeft: GAME_SECONDS }),
		);
		assert.deepStrictEqual(
			spreads,
			[...spreads].sort((a, b) => a - b),
		);
	});

	test("a seven point lead approaches certainty as the clock runs out", () => {
		const left = [900, 300, 120, 30, 5, 0].map((secondsLeft) =>
			win({ scoreDiff: 7, secondsLeft }),
		);
		assert.deepStrictEqual(
			left,
			[...left].sort((a, b) => a - b),
		);
		assert.isAbove(left.at(-1)!, 0.99);
	});

	test("a team that is favored at kickoff wins about three games in four", () => {
		const favorite = win({ secondsLeft: GAME_SECONDS, spread: 7 });
		assert.isAbove(favorite, 0.68);
		assert.isBelow(favorite, 0.82);
	});

	test("the ball in scoring range is worth more than the ball at the own goal line", () => {
		const deep = win({ situation: { ...FIRST_AND_TEN, yardsToGoal: 95 } });
		const redZone = win({
			situation: { ...FIRST_AND_TEN, yardsToGoal: 15 },
		});
		assert.isAbove(redZone, deep);
	});

	test("timeouts help the trailing team at the end of a half and not at the start of a game", () => {
		const gain = (late: Partial<WinInput>) =>
			win({ ...late, timeoutsOffense: 3 }) -
			win({ ...late, timeoutsOffense: 0 });
		const trailing = { scoreDiff: -3, secondsLeft: GAME_SECONDS / 2 + 60 };
		assert.isAbove(gain(trailing), 0.01);
		assert.isBelow(
			Math.abs(gain({ ...trailing, secondsLeft: GAME_SECONDS })),
			0.01,
		);
	});

	test("the defense's timeouts hurt a leading offense late in a half, and the offense's own change nothing", () => {
		const lead = { scoreDiff: 3, secondsLeft: 120 };
		const defenseGain =
			win({ ...lead, timeoutsDefense: 0 }) -
			win({ ...lead, timeoutsDefense: 3 });
		const ownGain =
			win({ ...lead, timeoutsOffense: 3 }) -
			win({ ...lead, timeoutsOffense: 0 });
		assert.isAbove(defenseGain, 0.005);
		assert.strictEqual(ownGain, 0);
	});

	test("a team down a field goal with the ball at the 12 and eight seconds left is near a coin flip", () => {
		const trailing = win({
			scoreDiff: -3,
			secondsLeft: 8,
			situation: { ...FIRST_AND_TEN, yardsToGoal: 12 },
		});
		assert.isAbove(trailing, 0.35);
		assert.isBelow(trailing, 0.6);
	});

	test("a field goal as the first half ends moves the defense by under six points of win probability", () => {
		const END_OF_FIRST_HALF = GAME_SECONDS / 2 + 5;
		const beforeKick =
			1 -
			win({
				scoreDiff: 0,
				secondsLeft: END_OF_FIRST_HALF,
				situation: { down: 1, toGo: 5, yardsToGoal: 5 },
			});
		const receivingTheSecondHalf = win({
			scoreDiff: -3,
			secondsLeft: GAME_SECONDS / 2,
			situation: { ...FIRST_AND_TEN, yardsToGoal: OWN_25 },
		});
		assert.isBelow(Math.abs(receivingTheSecondHalf - beforeKick), 0.06);
	});

	test("the half clock is read from the game clock when the situation does not carry one", () => {
		const base = { ...FIRST_AND_TEN, yardsToGoal: OWN_25 };
		const lateInHalf = win({
			secondsLeft: GAME_SECONDS / 2 + 5,
			situation: base,
		});
		const timed = win({
			secondsLeft: GAME_SECONDS / 2 + 5,
			situation: { ...base, halfSecondsLeft: 5 },
		});
		assert.strictEqual(lateInHalf, timed);
	});

	test("stays inside the clamp however lopsided the game", () => {
		assert.strictEqual(win({ scoreDiff: 80, secondsLeft: 10 }), 0.999);
		assert.strictEqual(win({ scoreDiff: -80, secondsLeft: 10 }), 0.001);
	});
});

describe("nflSecondsLeft", () => {
	const nfl = { numPeriods: 4, quarterLengthMinutes: 15 };

	test("reads like game_seconds_remaining with the NFL settings", () => {
		const left = (period: number, clockSeconds: number) =>
			nflSecondsLeft({ period, clockSeconds, ...nfl });
		assert.strictEqual(left(1, 900), 3600);
		assert.strictEqual(left(2, 900), 2700);
		assert.strictEqual(left(2, 0), 1800);
		assert.strictEqual(left(3, 450), 1350);
		assert.strictEqual(left(4, 120), 120);
		assert.strictEqual(left(4, 0), 0);
	});

	test("maps shorter quarters by the share of regulation left", () => {
		const left = nflSecondsLeft({
			period: 3,
			clockSeconds: 150,
			numPeriods: 4,
			quarterLengthMinutes: 5,
		});
		assert.strictEqual(left, 1350);
	});

	test("maps a different number of periods by the share of regulation left", () => {
		const left = nflSecondsLeft({
			period: 2,
			clockSeconds: 600,
			numPeriods: 2,
			quarterLengthMinutes: 20,
		});
		assert.strictEqual(left, 900);
	});

	test("overtime has no regulation time left", () => {
		for (const period of [5, 6]) {
			assert.strictEqual(
				nflSecondsLeft({ period, clockSeconds: 300, ...nfl }),
				0,
			);
		}
	});

	test("a clock reading outside its period is read as the nearest real one", () => {
		const left = (clockSeconds: number) =>
			nflSecondsLeft({ period: 1, clockSeconds, ...nfl });
		assert.strictEqual(left(1200), 3600);
		assert.strictEqual(left(-5), 2700);
	});
});

describe("halfSecondsLeft", () => {
	test("counts down each half of the game clock, and reads 1800 as the start of the second half", () => {
		assert.strictEqual(halfSecondsLeft(3600), 1800);
		assert.strictEqual(halfSecondsLeft(1805), 5);
		assert.strictEqual(halfSecondsLeft(1800), 1800);
		assert.strictEqual(halfSecondsLeft(120), 120);
		assert.strictEqual(halfSecondsLeft(0), 0);
	});
});
