import { assert, beforeEach, describe, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import { withTraits } from "../../../test/gmFixtures.ts";
import { teamTraitsOf } from "../../../test/fixtures/teamTraits.ts";
import {
	CUT_REFERENCE_AGE,
	RESIGN_SLACK_UNIT,
	STRATEGY_CUT_AGE_LOG_STEP,
	STRATEGY_RESIGN_SLACK_STEP,
	leagueContractBounds,
	resignSkipProbability,
	resignSlack,
	resignWalkProbability,
	retentionKey,
	strategyResignSlack,
} from "./retention.ts";
import {
	DROP_LOYALTY_EXPONENT,
	ENDOWMENT_MAX,
	NEUTRAL_TRAITS,
	RESIGN_LOYALTY_EXPONENT,
} from "../executive/testing/internals.ts";

const BASE_SKIP = 0.5;
const SLACK_CAP = RESIGN_SLACK_UNIT * 0.2;
const EXTREMES = [0, 1];
const EPS = 1e-9;

const withEndowment = (endowment: number) =>
	teamTraitsOf(withTraits({ endowment }), true);

describe("retentionKey", () => {
	test("no team and a neutral team leave the value alone", () => {
		for (const value of [-3, 0, 12.5, 40, 81.25]) {
			assert.isTrue(Object.is(retentionKey(value, true, undefined), value));
			assert.isTrue(
				Object.is(
					retentionKey(value, true, teamTraitsOf(NEUTRAL_TRAITS, true)),
					value,
				),
			);
		}
	});

	test("only his own draftees are scaled, by the drop loyalty", () => {
		const team = withEndowment(1);
		const { dropLoyalty } = team.knobs;
		assert.closeTo(dropLoyalty, ENDOWMENT_MAX ** DROP_LOYALTY_EXPONENT, EPS);
		assert.strictEqual(retentionKey(40, true, team), 40 * dropLoyalty);
		assert.strictEqual(retentionKey(40, false, team), 40);
	});

	test("a negative value is never multiplied", () => {
		assert.strictEqual(retentionKey(-5, true, withEndowment(1)), -5);
		assert.strictEqual(retentionKey(-5, true, withEndowment(0)), -5);
	});

	test("a low endowment GM discounts his draftees", () => {
		assert.isBelow(retentionKey(40, true, withEndowment(0)), 40);
	});
});

describe("resignSlack", () => {
	test("is exactly zero without a team, at neutral, and for other players", () => {
		assert.isTrue(Object.is(resignSlack(true, undefined), 0));
		assert.isTrue(
			Object.is(resignSlack(true, teamTraitsOf(NEUTRAL_TRAITS, true)), 0),
		);
		assert.isTrue(Object.is(resignSlack(false, withEndowment(1)), 0));
	});

	test("follows the re-sign loyalty for his draftees, inside the cap", () => {
		const high = withEndowment(1);
		assert.closeTo(
			resignSlack(true, high),
			RESIGN_SLACK_UNIT * (ENDOWMENT_MAX ** RESIGN_LOYALTY_EXPONENT - 1),
			EPS,
		);
		for (const endowment of EXTREMES) {
			const slack = resignSlack(true, withEndowment(endowment));
			assert.isAtMost(Math.abs(slack), SLACK_CAP);
		}
		assert.isBelow(resignSlack(true, withEndowment(0)), 0);
	});
});

describe("resignSkipProbability", () => {
	test("is the literal constant without a team, at neutral, and for other players", () => {
		assert.isTrue(Object.is(resignSkipProbability(true, undefined), BASE_SKIP));
		assert.isTrue(
			Object.is(
				resignSkipProbability(true, teamTraitsOf(NEUTRAL_TRAITS, true)),
				BASE_SKIP,
			),
		);
		assert.isTrue(
			Object.is(resignSkipProbability(false, withEndowment(1)), BASE_SKIP),
		);
	});

	test("loyalty lowers the skip chance, inside the clamp", () => {
		const team = withEndowment(1);
		assert.strictEqual(
			resignSkipProbability(true, team),
			BASE_SKIP / team.knobs.resignLoyalty,
		);
		for (const endowment of EXTREMES) {
			const p = resignSkipProbability(true, withEndowment(endowment));
			assert.isAtLeast(p, 0.2);
			assert.isAtMost(p, 0.8);
		}
		assert.isAbove(resignSkipProbability(true, withEndowment(0)), BASE_SKIP);
	});
});

describe("leagueContractBounds", () => {
	beforeEach(() => {
		resetG();
	});

	test("a contract signed before the playoffs starts this season", () => {
		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		const start = g.get("season");
		assert.deepStrictEqual(leagueContractBounds(), {
			min: start + g.get("minContractLength") - 1,
			max: start + g.get("maxContractLength") - 1,
		});
	});

	test("a contract signed after the playoffs start starts next season", () => {
		g.setWithoutSavingToDB("phase", PHASE.AFTER_DRAFT);
		const start = g.get("season") + 1;
		assert.deepStrictEqual(leagueContractBounds(), {
			min: start + g.get("minContractLength") - 1,
			max: start + g.get("maxContractLength") - 1,
		});
	});
});

describe("retentionKey by strategy", () => {
	const OLD = 33;
	const YOUNG = 23;

	test("no lean leaves the key alone", () => {
		assert.isTrue(Object.is(retentionKey(40, false, undefined, undefined), 40));
	});

	test("a rebuilding team keeps the younger of two players it values alike", () => {
		const key = (age: number) =>
			retentionKey(40, false, undefined, { age, strategy: "rebuilding" });
		assert.isAbove(key(YOUNG), key(OLD));
		assert.closeTo(
			key(OLD),
			40 * Math.exp(-STRATEGY_CUT_AGE_LOG_STEP * (OLD - CUT_REFERENCE_AGE)),
			EPS,
		);
	});

	test("a contending team keeps the older", () => {
		const key = (age: number) =>
			retentionKey(40, false, undefined, { age, strategy: "contending" });
		assert.isAbove(key(OLD), key(YOUNG));
	});

	test("the lean multiplies the loyalty of a GM to his draftees", () => {
		const team = withEndowment(1);
		const lean = { age: OLD, strategy: "contending" as const };
		assert.closeTo(
			retentionKey(40, true, team, lean),
			retentionKey(40, true, team) * retentionKey(1, false, undefined, lean),
			EPS,
		);
	});

	test("a negative value is not scaled by age either", () => {
		const lean = { age: OLD, strategy: "rebuilding" as const };
		assert.strictEqual(retentionKey(-5, false, undefined, lean), -5);
	});
});

describe("strategyResignSlack", () => {
	test("is zero without a club and at the reference age", () => {
		assert.strictEqual(strategyResignSlack(undefined), 0);
		assert.strictEqual(
			strategyResignSlack({ age: CUT_REFERENCE_AGE, strategy: "contending" }),
			0,
		);
	});

	test("a contending team stretches for an older player and a rebuilding team for a younger one", () => {
		const slack = (age: number, strategy: "contending" | "rebuilding") =>
			strategyResignSlack({ age, strategy });
		assert.closeTo(
			slack(CUT_REFERENCE_AGE + 3, "contending"),
			3 * STRATEGY_RESIGN_SLACK_STEP,
			EPS,
		);
		assert.isBelow(slack(CUT_REFERENCE_AGE + 3, "rebuilding"), 0);
		assert.isAbove(slack(CUT_REFERENCE_AGE - 3, "rebuilding"), 0);
		assert.strictEqual(slack(45, "contending"), slack(38, "contending"));
	});
});

describe("resignWalkProbability", () => {
	const typical = { probWilling: 0.7, capUse: 0.85, value: 55 };

	test("a typical deal falls through about as often as the old one in ten", () => {
		assert.closeTo(resignWalkProbability(typical), 0.1, 0.03);
	});

	test("an unhappy player walks more often than a happy one", () => {
		assert.isAbove(
			resignWalkProbability({ ...typical, probWilling: 0.2 }),
			resignWalkProbability({ ...typical, probWilling: 0.95 }),
		);
	});

	test("a team near its ceiling loses him more often than one with room", () => {
		assert.isAbove(
			resignWalkProbability({ ...typical, capUse: 1 }),
			resignWalkProbability({ ...typical, capUse: 0.5 }),
		);
	});

	test("a player the team rates highly walks less often than a backup", () => {
		assert.isBelow(
			resignWalkProbability({ ...typical, value: 80 }),
			resignWalkProbability({ ...typical, value: 40 }) / 3,
		);
	});

	test("the chance stays inside its bounds", () => {
		const low = resignWalkProbability({ probWilling: 1, capUse: 0, value: 99 });
		const high = resignWalkProbability({ probWilling: 0, capUse: 2, value: 0 });
		assert.isAtLeast(low, 0.01);
		assert.isAtMost(high, 0.4);
		assert.isAbove(high, low);
	});
});
