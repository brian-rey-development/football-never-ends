import { sum } from "@fne/kernel";
import { afterEach, assert, describe, test, vi } from "vitest";
import type {
	ExecutiveArchetype,
	ExecutiveTraits,
} from "../../../../common/executiveTypes.ts";
import {
	ARCHETYPE_MEANS,
	BACKGROUND_WEIGHTS,
	POSITION_GROUP,
} from "./archetypes.ts";
import { executiveRng } from "./rng.ts";
import {
	ACTIVITY_SHARPNESS,
	CAP_RESERVE_MAX,
	CAP_YEARS,
	centerLeagueTraits,
	DRAFT_AGE_LOG_STEP,
	DRAFT_POSITION_EXPONENT,
	DROP_LOYALTY_EXPONENT,
	drawTraits,
	ENDOWMENT_MAX,
	FA_AGE_LOG_STEP,
	FA_POSITION_EXPONENT,
	FA_PRICE_EXPONENT_MAX,
	NEUTRAL_TRAITS,
	POSITIONAL_MAX,
	RESIGN_LOYALTY_EXPONENT,
	RISK_YEARS,
	traitsToKnobs,
	type ExecutiveKnobs,
} from "./traits.ts";

const SEED = 20260101;
const EPSILON = 1e-12;
const LEAGUE_SIZE = 31;

afterEach(() => vi.restoreAllMocks());

const drawMany = (archetype: ExecutiveArchetype, count: number) =>
	Array.from({ length: count }, (_, i) =>
		drawTraits(archetype, executiveRng(SEED, i, "traits")),
	);

const deepEqual = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

const mean = (values: number[]) => sum(values) / values.length;

const uniformTraits = (value: number): ExecutiveTraits => ({
	...NEUTRAL_TRAITS,
	winNow: value,
	pickValue: value,
	riskTolerance: value,
	capDiscipline: value,
	activity: value,
	endowment: value,
	positional: {
		QB: value,
		OL: value,
		DL: value,
		LB: value,
		DB: value,
		SKILL: value,
		ST: value,
	},
});

describe("traitsToKnobs", () => {
	test("neutral traits map exactly to the current engine", () => {
		const {
			positionalMultiplier,
			draftPositionWeight,
			faPositionWeight,
			...scalars
		} = traitsToKnobs(NEUTRAL_TRAITS);
		assert.deepStrictEqual(scalars, {
			strategyThreshold: 20,
			rebuildThreshold: -20,
			strategyWeight: 1,
			pickValueMultiplier: 1,
			riskAversion: 0.25,
			contractsFactorScale: 1,
			activityWeight: 1,
			endowmentMultiplier: 1,
			tradeAttemptWeight: 1,
			draftAgeLogStep: 0,
			faAgeLogStep: 0,
			faPriceExponent: 0,
			capReserveFraction: 0,
			contractYearsShift: 0,
			dropLoyalty: 1,
			resignLoyalty: 1,
		});
		const weights = [
			positionalMultiplier,
			draftPositionWeight,
			faPositionWeight,
		];
		for (const value of weights.flatMap((w) => Object.values(w))) {
			assert.strictEqual(value, 1);
		}
	});

	test("neutral traits give the identity for every new knob", () => {
		const knobs = traitsToKnobs(NEUTRAL_TRAITS);
		const identities: [number, number][] = [
			[knobs.tradeAttemptWeight, 1],
			[knobs.draftAgeLogStep, 0],
			[knobs.faAgeLogStep, 0],
			[knobs.faPriceExponent, 0],
			[knobs.capReserveFraction, 0],
			[knobs.contractYearsShift, 0],
			[knobs.dropLoyalty, 1],
			[knobs.resignLoyalty, 1],
		];
		for (const [value, identity] of identities) {
			assert.isTrue(Object.is(value, identity), `${value} vs ${identity}`);
		}
		for (const group of Object.keys(knobs.draftPositionWeight)) {
			assert.isTrue(Object.is(knobs.draftPositionWeight[group as never], 1));
			assert.isTrue(Object.is(knobs.faPositionWeight[group as never], 1));
		}
	});

	test("price sensitivity only exists for an undisciplined half that ignores price", () => {
		const exponentAt = (capDiscipline: number) =>
			traitsToKnobs({ ...NEUTRAL_TRAITS, capDiscipline }).faPriceExponent;
		for (const capDiscipline of [0, 0.2, 0.49, 0.5]) {
			assert.isTrue(Object.is(exponentAt(capDiscipline), 0));
		}
		assert.isAbove(exponentAt(0.51), 0);
		assert.closeTo(exponentAt(1), FA_PRICE_EXPONENT_MAX, EPSILON);
	});

	test("extremes stay inside the bounds", () => {
		const low = traitsToKnobs(uniformTraits(0));
		const high = traitsToKnobs(uniformTraits(1));
		const positionalBound = POSITIONAL_MAX ** DRAFT_POSITION_EXPONENT;
		const faBound = POSITIONAL_MAX ** FA_POSITION_EXPONENT;
		const dropMax = ENDOWMENT_MAX ** DROP_LOYALTY_EXPONENT;
		const resignMax = ENDOWMENT_MAX ** RESIGN_LOYALTY_EXPONENT;
		const attemptMax = 1.5 ** ACTIVITY_SHARPNESS;
		const attemptMin = 0.5 ** ACTIVITY_SHARPNESS;
		for (const knobs of [low, high]) {
			for (const w of Object.values(knobs.draftPositionWeight)) {
				assert.isAtLeast(w, 1 / positionalBound - EPSILON);
				assert.isAtMost(w, positionalBound + EPSILON);
			}
			for (const w of Object.values(knobs.faPositionWeight)) {
				assert.isAtLeast(w, 1 / faBound - EPSILON);
				assert.isAtMost(w, faBound + EPSILON);
			}
			assert.isAtLeast(knobs.tradeAttemptWeight, attemptMin - EPSILON);
			assert.isAtMost(knobs.tradeAttemptWeight, attemptMax + EPSILON);
			assert.isAtLeast(knobs.dropLoyalty, 1 / dropMax - EPSILON);
			assert.isAtMost(knobs.dropLoyalty, dropMax + EPSILON);
			assert.isAtLeast(knobs.resignLoyalty, 1 / resignMax - EPSILON);
			assert.isAtMost(knobs.resignLoyalty, resignMax + EPSILON);
			assert.isAtLeast(knobs.capReserveFraction, 0);
			assert.isAtMost(knobs.capReserveFraction, CAP_RESERVE_MAX + EPSILON);
			assert.isAtMost(
				Math.abs(knobs.contractYearsShift),
				RISK_YEARS + CAP_YEARS + EPSILON,
			);
		}
		assert.closeTo(high.draftPositionWeight.QB, positionalBound, EPSILON);
		assert.closeTo(low.draftAgeLogStep, -DRAFT_AGE_LOG_STEP, EPSILON);
		assert.closeTo(high.faAgeLogStep, FA_AGE_LOG_STEP, EPSILON);
		assert.closeTo(high.contractYearsShift, 0.5, EPSILON);
		assert.closeTo(low.contractYearsShift, -0.5, EPSILON);
		assert.strictEqual(low.capReserveFraction, 0);
		assert.closeTo(high.capReserveFraction, CAP_RESERVE_MAX, EPSILON);
	});

	test("each trait moves only its own knobs", () => {
		const perturbed = (patch: Partial<ExecutiveTraits>) =>
			traitsToKnobs({ ...NEUTRAL_TRAITS, ...patch });
		const base = traitsToKnobs(NEUTRAL_TRAITS);
		const changed = (knobs: ExecutiveKnobs) =>
			(Object.keys(base) as (keyof ExecutiveKnobs)[])
				.filter((key) => !deepEqual(base[key], knobs[key]))
				.sort();
		const expected: [Partial<ExecutiveTraits>, string[]][] = [
			[
				{ winNow: 0.9 },
				[
					"draftAgeLogStep",
					"faAgeLogStep",
					"rebuildThreshold",
					"strategyThreshold",
					"strategyWeight",
				],
			],
			[{ pickValue: 0.9 }, ["pickValueMultiplier"]],
			[{ riskTolerance: 0.9 }, ["contractYearsShift", "riskAversion"]],
			[
				{ capDiscipline: 0.9 },
				[
					"capReserveFraction",
					"contractYearsShift",
					"contractsFactorScale",
					"faPriceExponent",
				],
			],
			[{ activity: 0.9 }, ["activityWeight", "tradeAttemptWeight"]],
			[
				{ endowment: 0.9 },
				["dropLoyalty", "endowmentMultiplier", "resignLoyalty"],
			],
			[{ candor: 0.9 }, []],
			[
				{ positional: { ...NEUTRAL_TRAITS.positional, OL: 0.9 } },
				["draftPositionWeight", "faPositionWeight", "positionalMultiplier"],
			],
		];
		for (const [patch, keys] of expected) {
			assert.deepStrictEqual(changed(perturbed(patch)), keys);
		}
	});

	test("extremes hit the spec ranges", () => {
		const low = traitsToKnobs(uniformTraits(0));
		const high = traitsToKnobs(uniformTraits(1));
		assert.strictEqual(low.strategyThreshold, 28);
		assert.strictEqual(high.strategyThreshold, 12);
		assert.strictEqual(low.rebuildThreshold, -12);
		assert.strictEqual(high.rebuildThreshold, -28);
		assert.closeTo(low.strategyWeight, 1 / 1.5, EPSILON);
		assert.closeTo(high.strategyWeight, 1.5, EPSILON);
		assert.closeTo(low.pickValueMultiplier, 0.8, EPSILON);
		assert.closeTo(high.pickValueMultiplier, 1.25, EPSILON);
		assert.closeTo(low.riskAversion, 0.4, EPSILON);
		assert.closeTo(high.riskAversion, 0.1, EPSILON);
		assert.closeTo(low.contractsFactorScale, 0.7, EPSILON);
		assert.closeTo(high.contractsFactorScale, 1.3, EPSILON);
		assert.closeTo(low.activityWeight, 0.5, EPSILON);
		assert.closeTo(high.activityWeight, 1.5, EPSILON);
		assert.closeTo(low.endowmentMultiplier, 0.94, EPSILON);
		assert.closeTo(high.endowmentMultiplier, 1.08, EPSILON);
		assert.closeTo(low.positionalMultiplier.QB, 1 / 1.1, EPSILON);
		assert.closeTo(high.positionalMultiplier.QB, 1.1, EPSILON);
	});
});

describe("strategy factors", () => {
	test("a factor raised to the neutral weight is itself", () => {
		const factors = [0.8, 0.825, 0.85, 0.875, 0.925, 0.95, 1.0375, 1.05, 1.1];
		const weight = traitsToKnobs(NEUTRAL_TRAITS).strategyWeight;
		for (const factor of factors) {
			assert.isTrue(Object.is(factor ** weight, factor));
			assert.isTrue(Object.is(factor ** (1 / weight), factor));
		}
	});
});

describe("drawTraits", () => {
	test("archetypes differ in the expected direction", () => {
		const gamblers = drawMany("gambler", 500);
		const builders = drawMany("draftBuilder", 500);
		const traditionalists = drawMany("traditionalist", 500);
		const winNowGap =
			mean(gamblers.map((t) => t.winNow)) - mean(builders.map((t) => t.winNow));
		assert.isAtLeast(winNowGap, 0.4);
		assert.isAbove(mean(traditionalists.map((t) => t.positional.OL)), 0.65);
	});

	test("draws stay in [0, 1] with the spec spread", () => {
		const draws = drawMany("opportunist", 2000);
		const values = draws.flatMap((t) => [
			t.winNow,
			t.candor,
			...Object.values(t.positional),
		]);
		for (const value of values) {
			assert.isAtLeast(value, 0);
			assert.isAtMost(value, 1);
		}
		const winNow = draws.map((t) => t.winNow);
		const average = mean(winNow);
		const sd = Math.sqrt(mean(winNow.map((v) => (v - average) ** 2)));
		assert.closeTo(sd, 0.15, 0.02);
	});

	test("never consumes Math.random", () => {
		const spy = vi.spyOn(Math, "random");
		drawMany("gambler", 10);
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("is deterministic for the same stream", () => {
		const a = drawTraits("accountant", executiveRng(SEED, 3, "traits"));
		const b = drawTraits("accountant", executiveRng(SEED, 3, "traits"));
		assert.deepStrictEqual(a, b);
		assert.strictEqual(a.version, 1);
	});
});

describe("centerLeagueTraits", () => {
	test("puts every league mean at 0.5", () => {
		const centered = centerLeagueTraits(drawMany("gambler", LEAGUE_SIZE));
		const scalarKeys = [
			"winNow",
			"pickValue",
			"riskTolerance",
			"capDiscipline",
			"activity",
			"endowment",
			"candor",
		] as const;
		for (const key of scalarKeys) {
			assert.closeTo(mean(centered.map((t) => t[key])), 0.5, 0.02);
		}
		assert.closeTo(mean(centered.map((t) => t.positional.QB)), 0.5, 0.02);
		for (const t of centered) {
			for (const value of [
				t.winNow,
				t.candor,
				...Object.values(t.positional),
			]) {
				assert.isAtLeast(value, 0);
				assert.isAtMost(value, 1);
			}
		}
	});

	test("centering against fixed GMs puts the combined mean at 0.5 and leaves them alone", () => {
		const fixed = centerLeagueTraits(drawMany("gambler", 8)).map((t) => ({
			...t,
			winNow: 0.6,
		}));
		const centered = centerLeagueTraits(drawMany("gambler", 8), fixed);
		const combined = [...fixed, ...centered].map((t) => t.winNow);
		const mean = combined.reduce((a, b) => a + b, 0) / combined.length;
		assert.approximately(mean, 0.5, 0.01);
		assert.strictEqual(fixed[0]!.winNow, 0.6);
	});

	test("returns an empty league unchanged", () => {
		assert.deepStrictEqual(centerLeagueTraits([]), []);
		assert.deepStrictEqual(centerLeagueTraits([], drawMany("gambler", 3)), []);
	});
});

describe("tables", () => {
	test("position groups cover every football position", () => {
		assert.deepStrictEqual(
			[
				"QB",
				"RB",
				"WR",
				"TE",
				"OL",
				"DL",
				"LB",
				"CB",
				"S",
				"K",
				"P",
				"KR",
				"PR",
			].map((p) => POSITION_GROUP[p]),
			[
				"QB",
				"SKILL",
				"SKILL",
				"SKILL",
				"OL",
				"DL",
				"LB",
				"DB",
				"DB",
				"ST",
				"ST",
				"ST",
				"ST",
			],
		);
	});

	test("background weights favor listed backgrounds", () => {
		const gambler = Object.fromEntries(BACKGROUND_WEIGHTS.gambler);
		assert.strictEqual(gambler.formerPlayer, 3);
		assert.strictEqual(gambler.capologist, 1);
		assert.strictEqual(ARCHETYPE_MEANS.gambler.winNow, 0.8);
	});
});
