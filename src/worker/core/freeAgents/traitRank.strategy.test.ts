import { assert, describe, test } from "vitest";
import type { TeamTraits } from "../executive/index.ts";
import { teamTraitsOf } from "../../../test/fixtures/teamTraits.ts";
import {
	FA_REFERENCE_AGE,
	STRATEGY_FA_AGE_LOG_STEP,
	STRATEGY_FILL_AGE_LOG_STEP,
	fillRank,
	leanRank,
} from "./traitRank.ts";

const CAP = 200000;
const AMOUNT = 3000;
const DIFF = 1.5;
const OLD = 32;
const YOUNG = 23;
const EPS = 1e-12;

const NEUTRAL_TEAM = teamTraitsOf();

const rank = (
	age: number,
	strategy: "contending" | "rebuilding" | undefined,
	team?: TeamTraits,
	diff = DIFF,
) => leanRank(diff, { group: "OL", age }, AMOUNT, CAP, team, strategy);

describe("leanRank by strategy", () => {
	test("without a strategy the rank is the plain difference", () => {
		assert.isTrue(Object.is(rank(OLD, undefined), DIFF));
		assert.isTrue(Object.is(rank(OLD, undefined, NEUTRAL_TEAM), DIFF));
	});

	test("a contending team ranks the older of two equal free agents higher", () => {
		assert.isAbove(rank(OLD, "contending"), rank(YOUNG, "contending"));
		assert.closeTo(
			rank(OLD, "contending"),
			DIFF * Math.exp(STRATEGY_FA_AGE_LOG_STEP * (OLD - FA_REFERENCE_AGE)),
			EPS,
		);
	});

	test("a rebuilding team ranks the younger higher", () => {
		assert.isAbove(rank(YOUNG, "rebuilding"), rank(OLD, "rebuilding"));
		assert.closeTo(
			rank(OLD, "rebuilding"),
			DIFF * Math.exp(-STRATEGY_FA_AGE_LOG_STEP * (OLD - FA_REFERENCE_AGE)),
			EPS,
		);
	});

	test("a neutral GM ranks as a team with no GM does", () => {
		for (const strategy of ["contending", "rebuilding"] as const) {
			for (const age of [YOUNG, FA_REFERENCE_AGE, OLD]) {
				assert.isTrue(
					Object.is(rank(age, strategy, NEUTRAL_TEAM), rank(age, strategy)),
				);
			}
		}
	});

	test("a signing that makes the team worse is never scaled", () => {
		assert.strictEqual(rank(OLD, "contending", undefined, -2), -2);
		assert.strictEqual(rank(YOUNG, "rebuilding", NEUTRAL_TEAM, -2), -2);
	});
});

describe("fillRank", () => {
	test("leans a player's value to the club's direction by his age", () => {
		assert.isAbove(fillRank(40, OLD, "contending"), 40);
		assert.isBelow(fillRank(40, YOUNG, "contending"), 40);
		assert.isBelow(fillRank(40, OLD, "rebuilding"), 40);
		assert.isAbove(fillRank(40, YOUNG, "rebuilding"), 40);
		assert.closeTo(
			fillRank(40, OLD, "contending"),
			40 * Math.exp(STRATEGY_FILL_AGE_LOG_STEP * (OLD - FA_REFERENCE_AGE)),
			EPS,
		);
	});

	test("the reference age and a value of zero or less are left alone", () => {
		assert.strictEqual(fillRank(40, FA_REFERENCE_AGE, "rebuilding"), 40);
		assert.strictEqual(fillRank(-3, OLD, "contending"), -3);
	});
});
