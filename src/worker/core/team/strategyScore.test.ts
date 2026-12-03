import { assert, describe, test } from "vitest";
import {
	MIN_STRATEGY_DWELL,
	dwellIsOver,
	footballStrategyScore,
	leagueReferenceOf,
	type StrategyInputs,
} from "./strategyScore.ts";

const NUM_GAMES = 17;
const THRESHOLD = 20;
const LEAGUE = { age: 26.5, capRoomShare: 0.1 };
const EPS = 1e-9;

const inputs = (overrides: Partial<StrategyInputs> = {}): StrategyInputs => ({
	won: NUM_GAMES / 2,
	dWon: 0,
	age: LEAGUE.age,
	youngStars: 0,
	capRoomShare: LEAGUE.capRoomShare,
	...overrides,
});

const football = (overrides: Partial<StrategyInputs> = {}) =>
	footballStrategyScore(inputs(overrides), NUM_GAMES, LEAGUE);

describe("footballStrategyScore", () => {
	test("an average team scores zero", () => {
		assert.closeTo(football(), 0, EPS);
	});

	test("the record counts in 82 game units, so 13 wins cross the threshold", () => {
		assert.isAbove(football({ won: 13 }), THRESHOLD);
		assert.isBelow(football({ won: 4 }), -THRESHOLD);
		assert.isBelow(Math.abs(football({ won: 10 })), THRESHOLD);
	});

	test("a rising record counts on top of the record itself", () => {
		assert.isAbove(football({ won: 11, dWon: 4 }), football({ won: 11 }));
		assert.isAbove(football({ won: 11, dWon: 4 }), THRESHOLD);
	});

	test("age counts against the league and not against a fixed age", () => {
		const older = { age: LEAGUE.age + 2, capRoomShare: LEAGUE.capRoomShare };
		assert.closeTo(
			footballStrategyScore(inputs({ age: 28.5 }), NUM_GAMES, older),
			0,
			EPS,
		);
		assert.isBelow(football({ age: 28.5 }), 0);
		assert.isAbove(football({ age: 25 }), 0);
	});

	test("young stars add points up to two of them", () => {
		assert.isAbove(football({ youngStars: 1 }), football());
		assert.isAbove(football({ youngStars: 2 }), football({ youngStars: 1 }));
		assert.strictEqual(
			football({ youngStars: 5 }),
			football({ youngStars: 2 }),
		);
		assert.isBelow(football({ youngStars: 5 }), THRESHOLD);
	});

	test("cap room next season raises the score and a full payroll lowers it", () => {
		assert.isAbove(football({ capRoomShare: 0.3 }), 0);
		assert.isBelow(football({ capRoomShare: -0.05 }), 0);
		assert.isBelow(football({ capRoomShare: 0.3 }), THRESHOLD);
	});
});

describe("leagueReferenceOf", () => {
	test("is the mean of the teams", () => {
		const reference = leagueReferenceOf([
			inputs({ age: 25, capRoomShare: 0 }),
			inputs({ age: 28, capRoomShare: 0.2 }),
		]);
		assert.closeTo(reference.age, 26.5, EPS);
		assert.closeTo(reference.capRoomShare, 0.1, EPS);
	});

	test("an empty league has a finite reference", () => {
		assert.deepStrictEqual(leagueReferenceOf([]), { age: 0, capRoomShare: 0 });
	});
});

describe("dwellIsOver", () => {
	test("a team that never changed direction is free to change it", () => {
		assert.isTrue(dwellIsOver(2030, undefined));
	});

	test("a team holds a new direction for the minimum dwell", () => {
		const since = 2030;
		for (let k = 0; k < MIN_STRATEGY_DWELL; k++) {
			assert.isFalse(dwellIsOver(since + k, since));
		}
		assert.isTrue(dwellIsOver(since + MIN_STRATEGY_DWELL, since));
	});
});
