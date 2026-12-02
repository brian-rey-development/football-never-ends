import { assert, describe, test } from "vitest";
import {
	averageKicker,
	fourthDownProbabilities,
	offenseEdge,
	type FourthDownInput,
} from "./fourthDownChoice.ts";
import { PHASE_EARLY, PHASE_FINAL_MINUTES } from "./situation.ts";
import type { PlayerGameSim } from "./types.ts";

const KICK_YARDS_ADDED = 17;
const LONG_VERSUS_SHORT_KICK_GAP = 0.3;
const MAX_MATCHUP_SWING = 0.5;

const probMakeAt = (yardsToGoal: number) =>
	Math.min(0.99, Math.max(0, 1.45 - 0.0165 * (yardsToGoal + KICK_YARDS_ADDED)));

const base = (overrides: Partial<FourthDownInput>): FourthDownInput => {
	const yardsToGoal = overrides.yardsToGoal ?? 50;
	return {
		toGo: 5,
		yardsToGoal,
		scoreDiff: 0,
		phase: PHASE_EARLY,
		probMakeFieldGoal: probMakeAt(yardsToGoal),
		probMakeFieldGoalAverageKicker: probMakeAt(yardsToGoal),
		offenseEdge: 0,
		teamTendency: 0,
		goFactor: 1,
		neverPunt: false,
		...overrides,
	};
};

describe("fourthDownProbabilities", () => {
	test("sums to one", () => {
		for (const yardsToGoal of [8, 25, 38, 52, 80]) {
			const { go, fieldGoal, punt } = fourthDownProbabilities(
				base({ yardsToGoal }),
			);
			assert.closeTo(go + fieldGoal + punt, 1, 1e-9);
		}
	});

	test("4th and 1 at the opponent 35 goes far more than 4th and 8 at the own 30", () => {
		const short = fourthDownProbabilities(base({ toGo: 1, yardsToGoal: 35 }));
		const long = fourthDownProbabilities(base({ toGo: 8, yardsToGoal: 70 }));
		assert.isAbove(short.go, 0.5);
		assert.isBelow(long.go, 0.5);
		assert.isAbove(short.go, 5 * long.go);
	});

	test("kicks more as the field goal gets shorter", () => {
		const attempts = [50, 42, 36, 30, 22, 12].map(
			(yardsToGoal) =>
				fourthDownProbabilities(base({ toGo: 7, yardsToGoal })).fieldGoal,
		);
		for (let i = 1; i < attempts.length; i += 1) {
			assert.isAtLeast(attempts[i] as number, attempts[i - 1] as number);
		}
		assert.isAbove(
			attempts.at(-1) as number,
			(attempts[0] as number) + LONG_VERSUS_SHORT_KICK_GAP,
		);
	});

	test("goes for it more when trailing late than when tied early", () => {
		const early = fourthDownProbabilities(
			base({ toGo: 4, yardsToGoal: 55, scoreDiff: 0, phase: PHASE_EARLY }),
		);
		const late = fourthDownProbabilities(
			base({
				toGo: 4,
				yardsToGoal: 55,
				scoreDiff: -6,
				phase: PHASE_FINAL_MINUTES,
			}),
		);
		assert.isAbove(late.go, early.go);
	});

	test("a weak kicker attempts fewer 50+ yard field goals", () => {
		const average = fourthDownProbabilities(
			base({ toGo: 7, yardsToGoal: 33, probMakeFieldGoalAverageKicker: 0.6 }),
		);
		const weak = fourthDownProbabilities(
			base({
				toGo: 7,
				yardsToGoal: 33,
				probMakeFieldGoal: 0.35,
				probMakeFieldGoalAverageKicker: 0.6,
			}),
		);
		const strong = fourthDownProbabilities(
			base({
				toGo: 7,
				yardsToGoal: 33,
				probMakeFieldGoal: 0.8,
				probMakeFieldGoalAverageKicker: 0.6,
			}),
		);
		assert.isBelow(weak.fieldGoal, average.fieldGoal);
		assert.isAbove(strong.fieldGoal, average.fieldGoal);
		assert.isAbove(weak.go, average.go);
	});

	test("when it never punts the choice is go or kick by the kick share alone", () => {
		const open = fourthDownProbabilities(base({ toGo: 7, yardsToGoal: 28 }));
		const desperate = fourthDownProbabilities(
			base({ toGo: 7, yardsToGoal: 28, neverPunt: true }),
		);
		assert.strictEqual(desperate.punt, 0);
		assert.closeTo(desperate.fieldGoal, open.fieldGoal / (1 - open.go), 1e-9);
		assert.closeTo(desperate.go + desperate.fieldGoal, 1, 1e-9);
	});

	test("goes for it every time when it never punts and cannot kick", () => {
		const { go, fieldGoal } = fourthDownProbabilities(
			base({ yardsToGoal: 60, probMakeFieldGoal: 0, neverPunt: true }),
		);
		assert.strictEqual(go, 1);
		assert.strictEqual(fieldGoal, 0);
	});

	test("does not kick when the kicker would miss most tries, however far the average kicker is from making it", () => {
		const { fieldGoal } = fourthDownProbabilities(
			base({
				toGo: 7,
				yardsToGoal: 40,
				probMakeFieldGoal: 0.25,
				probMakeFieldGoalAverageKicker: 0.25,
			}),
		);
		assert.strictEqual(fieldGoal, 0);
	});

	test("never kicks when the kicker has no chance", () => {
		const { fieldGoal } = fourthDownProbabilities(
			base({ yardsToGoal: 20, probMakeFieldGoal: 0 }),
		);
		assert.strictEqual(fieldGoal, 0);
	});

	test("a better offense matchup goes for it more, within a small bound", () => {
		const even = fourthDownProbabilities(base({ toGo: 2, yardsToGoal: 45 }));
		const strong = fourthDownProbabilities(
			base({ toGo: 2, yardsToGoal: 45, offenseEdge: 1 }),
		);
		const weak = fourthDownProbabilities(
			base({ toGo: 2, yardsToGoal: 45, offenseEdge: -1 }),
		);
		assert.isAbove(strong.go, even.go);
		assert.isBelow(weak.go, even.go);
		assert.isBelow(strong.go - weak.go, MAX_MATCHUP_SWING);
	});

	test("fourthDownFactor scales the go share and stays below certainty", () => {
		const normal = fourthDownProbabilities(base({ toGo: 3, yardsToGoal: 45 }));
		const eager = fourthDownProbabilities(
			base({ toGo: 3, yardsToGoal: 45, goFactor: 100 }),
		);
		const never = fourthDownProbabilities(
			base({ toGo: 3, yardsToGoal: 45, goFactor: 0 }),
		);
		assert.isAbove(eager.go, normal.go);
		assert.isAtMost(eager.go, 0.99);
		assert.strictEqual(never.go, 0);
	});

	test("a negative factor acts like zero and a non-finite one like the default", () => {
		const situation = { toGo: 3, yardsToGoal: 45 };
		const normal = fourthDownProbabilities(base(situation));
		const negative = fourthDownProbabilities(
			base({ ...situation, goFactor: -2 }),
		);
		const notANumber = fourthDownProbabilities(
			base({ ...situation, goFactor: Number.NaN }),
		);
		assert.strictEqual(negative.go, 0);
		assert.closeTo(negative.fieldGoal + negative.punt, 1, 1e-9);
		assert.deepStrictEqual(notANumber, normal);
	});

	test("ignores non-finite inputs instead of returning NaN", () => {
		const result = fourthDownProbabilities(
			base({
				toGo: 3,
				yardsToGoal: 45,
				offenseEdge: Number.NaN,
				teamTendency: Number.NaN,
				probMakeFieldGoal: Number.NaN,
			}),
		);
		for (const value of Object.values(result)) {
			assert.isTrue(Number.isFinite(value));
		}
		assert.closeTo(result.go + result.fieldGoal + result.punt, 1, 1e-9);
	});
});

describe("offenseEdge", () => {
	const strongOffense = {
		rushing: 0.8,
		runBlocking: 0.8,
		receiving: 0.5,
		passBlocking: 0.5,
	};
	const defense = { runStopping: 0.5, passRushing: 0.5, passCoverage: 0.5 };

	test("short yardage weighs the run game and long yardage the pass game", () => {
		assert.isAbove(offenseEdge(1, strongOffense, defense), 0.2);
		assert.isBelow(offenseEdge(8, strongOffense, defense), 0);
	});
});

describe("averageKicker", () => {
	test("is scaled like the real kicker's composites by home court advantage", () => {
		// averageKicker reads only the composites, a full PlayerGameSim is not needed
		const kicker = {
			compositeRating: { kickingPower: 0.5, kickingAccuracy: 0.5 },
		} as unknown as PlayerGameSim;
		const neutral = averageKicker(kicker);
		const home = averageKicker(kicker, 1.1);
		assert.closeTo(
			home.compositeRating.kickingPower,
			1.1 * neutral.compositeRating.kickingPower,
			1e-9,
		);
	});

	test("replaces the kicker composites without mutating the input", () => {
		// averageKicker reads only the composites, a full PlayerGameSim is not needed
		const kicker = {
			compositeRating: { kickingPower: 0.95, kickingAccuracy: 0.9, speed: 1 },
		} as unknown as PlayerGameSim;
		const average = averageKicker(kicker);
		assert.strictEqual(kicker.compositeRating.kickingPower, 0.95);
		assert.isBelow(average.compositeRating.kickingPower, 0.95);
		assert.strictEqual(average.compositeRating.speed, 1);
	});
});
