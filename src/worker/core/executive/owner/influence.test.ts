import { assert, describe, test } from "vitest";
import type { CoachExecutive } from "../../../../common/executiveTypes.ts";
import { makeCoach } from "../../../../test/gmFixtures.ts";
import {
	DRAFT_POSITION_EXPONENT,
	FA_POSITION_EXPONENT,
	NEUTRAL_TRAITS,
	traitsToKnobs,
} from "../kernel/traits.ts";
import {
	OWNER_PULL,
	rapportOf,
	schemeFactors,
	withOwnerPull,
	withSchemeDemand,
} from "./influence.ts";
import { NEUTRAL_OWNER_TRAITS } from "../kernel/ownerSpec.ts";

const TOLERANCE = 1e-9;
const AMBITIOUS = 0.8;
const FRUGAL = 0.7;
const HANDS_ON = 1;
const HANDS_OFF = 0;
const SEVERE_FACTOR = 1.2;

describe("withOwnerPull", () => {
	test("a norm owner returns the same traits object", () => {
		assert.strictEqual(
			withOwnerPull(NEUTRAL_TRAITS, NEUTRAL_OWNER_TRAITS),
			NEUTRAL_TRAITS,
		);
	});

	test("involvement alone moves nothing when ambition and frugality are the norm", () => {
		const owner = { ...NEUTRAL_OWNER_TRAITS, involvement: HANDS_ON };
		assert.strictEqual(withOwnerPull(NEUTRAL_TRAITS, owner), NEUTRAL_TRAITS);
	});

	test("an ambitious owner at the norm of involvement pulls winNow by the pull times his lean", () => {
		const owner = { ...NEUTRAL_OWNER_TRAITS, ambition: AMBITIOUS };
		const pulled = withOwnerPull(NEUTRAL_TRAITS, owner);
		assert.closeTo(
			pulled.winNow,
			0.5 + OWNER_PULL * (AMBITIOUS - 0.5),
			TOLERANCE,
		);
		assert.strictEqual(pulled.capDiscipline, NEUTRAL_TRAITS.capDiscipline);
	});

	test("a frugal owner pulls capDiscipline and leaves winNow", () => {
		const owner = { ...NEUTRAL_OWNER_TRAITS, frugality: FRUGAL };
		const pulled = withOwnerPull(NEUTRAL_TRAITS, owner);
		assert.closeTo(
			pulled.capDiscipline,
			0.5 + OWNER_PULL * (FRUGAL - 0.5),
			TOLERANCE,
		);
		assert.strictEqual(pulled.winNow, NEUTRAL_TRAITS.winNow);
	});

	test("a hands-off owner never moves the GM and a hands-on one moves him twice as far", () => {
		const base = { ...NEUTRAL_OWNER_TRAITS, ambition: AMBITIOUS };
		const off = withOwnerPull(NEUTRAL_TRAITS, {
			...base,
			involvement: HANDS_OFF,
		});
		const on = withOwnerPull(NEUTRAL_TRAITS, {
			...base,
			involvement: HANDS_ON,
		});
		assert.strictEqual(off.winNow, NEUTRAL_TRAITS.winNow);
		assert.closeTo(
			on.winNow - 0.5,
			2 * OWNER_PULL * (AMBITIOUS - 0.5),
			TOLERANCE,
		);
	});

	test("never leaves the 0 to 1 range", () => {
		const owner = { ...NEUTRAL_OWNER_TRAITS, ambition: 1, involvement: 1 };
		const high = withOwnerPull({ ...NEUTRAL_TRAITS, winNow: 0.9 }, owner);
		assert.strictEqual(high.winNow, 1);
		const low = withOwnerPull(
			{ ...NEUTRAL_TRAITS, winNow: 0.1 },
			{ ...owner, ambition: 0 },
		);
		assert.strictEqual(low.winNow, 0);
	});

	test("leaves every other trait alone", () => {
		const owner = {
			...NEUTRAL_OWNER_TRAITS,
			ambition: AMBITIOUS,
			frugality: FRUGAL,
		};
		const pulled = withOwnerPull(NEUTRAL_TRAITS, owner);
		assert.deepStrictEqual(
			{ ...pulled, winNow: 0.5, capDiscipline: 0.5 },
			NEUTRAL_TRAITS,
		);
	});
});

describe("schemeFactors", () => {
	const scheme = { offense: "airRaid", defense: "nickel" } as const;

	test("no scheme gives no factors, which is the old behavior", () => {
		assert.isUndefined(schemeFactors(undefined, 0.9));
	});

	test("a GM at the norm of rapport takes the schemes' demand at face value", () => {
		const factors = schemeFactors(scheme, 0.5)!;
		assert.closeTo(factors.QB, 1.06, TOLERANCE);
		assert.closeTo(factors.DB, 1.05, TOLERANCE);
		assert.closeTo(factors.LB, 0.97, TOLERANCE);
		assert.closeTo(factors.OL, 0.97, TOLERANCE);
		assert.strictEqual(factors.DL, 1);
		assert.strictEqual(factors.ST, 1);
	});

	test("more rapport gives the coach more of his players and less gives fewer", () => {
		const trusted = schemeFactors(scheme, 0.9)!;
		const distrusted = schemeFactors(scheme, 0.1)!;
		assert.isAbove(trusted.QB, 1.06);
		assert.isBelow(distrusted.QB, 1.06);
		assert.isAbove(distrusted.QB, 1);
		assert.isBelow(trusted.OL, 0.97);
	});

	test("no rapport gives the coach nothing", () => {
		const none = schemeFactors(scheme, 0)!;
		assert.isTrue(Object.values(none).every((factor) => factor === 1));
	});

	test("the demand stays small enough that a GM keeps his own lean", () => {
		const trusted = schemeFactors(scheme, 1)!;
		assert.isBelow(Math.max(...Object.values(trusted)), SEVERE_FACTOR);
	});
});

describe("rapportOf", () => {
	test("is the norm without a coach or before a season has moved it", () => {
		assert.strictEqual(rapportOf(undefined), 0.5);
		assert.strictEqual(rapportOf(makeCoach(1, 3)), 0.5);
	});

	test("reads the open tenure and not a closed one", () => {
		const coach: CoachExecutive = {
			...makeCoach(1, 3),
			tenures: [
				{
					tid: 2,
					start: { season: 1990, phase: 0 },
					end: { season: 1995, phase: 0 },
					rapport: 0.1,
				},
				{ tid: 3, start: { season: 2000, phase: 0 }, rapport: 0.8 },
			],
		};
		assert.strictEqual(rapportOf(coach), 0.8);
	});
});

describe("withSchemeDemand", () => {
	const knobs = traitsToKnobs(NEUTRAL_TRAITS);

	test("no factors returns the same knobs object", () => {
		assert.strictEqual(withSchemeDemand(knobs, undefined), knobs);
	});

	test("derives the draft and free agency weights from the multiplied lean", () => {
		const factors = schemeFactors(
			{ offense: "airRaid", defense: "nickel" },
			0.5,
		)!;
		const next = withSchemeDemand(knobs, factors);
		assert.closeTo(next.positionalMultiplier.QB, 1.06, TOLERANCE);
		assert.closeTo(
			next.draftPositionWeight.QB,
			1.06 ** DRAFT_POSITION_EXPONENT,
			1e-6,
		);
		assert.closeTo(
			next.faPositionWeight.DB,
			1.05 ** FA_POSITION_EXPONENT,
			1e-6,
		);
		assert.strictEqual(next.draftPositionWeight.ST, 1);
	});

	test("leaves the knobs that are not about positions alone", () => {
		const factors = schemeFactors(
			{ offense: "powerRun", defense: "threeFour" },
			0.5,
		);
		const next = withSchemeDemand(knobs, factors);
		assert.deepStrictEqual(
			{
				...next,
				positionalMultiplier: knobs.positionalMultiplier,
				draftPositionWeight: knobs.draftPositionWeight,
				faPositionWeight: knobs.faPositionWeight,
			},
			knobs,
		);
	});
});
