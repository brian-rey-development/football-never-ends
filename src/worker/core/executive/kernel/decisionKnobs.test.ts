import { afterEach, assert, describe, test, vi } from "vitest";
import type { TeamTraits } from "./traits.ts";
import { teamTraitsOf } from "../../../../test/fixtures/teamTraits.ts";
import {
	ageFactor,
	applyIfPositive,
	capCeiling,
	ditherOf,
	maxYearsForAge,
	withTraitYears,
} from "./decisionKnobs.ts";
import { CAP_RESERVE_MAX } from "./traits.ts";
import { withTraits } from "../../../../test/gmFixtures.ts";

const PID_COUNT = 10000;
const BOUNDS = { min: 2021, max: 2025 };
const SALARY_CAP = 200000;
const GRID = [0, 0.25, 0.5, 0.75, 1];
const MEAN_TOLERANCE = 0.03;

// Picks a demanded end year from a weight per length, deterministically from the pid
const demandExp = (pid: number, weights: number[]) => {
	let point = ditherOf(pid * 7919 + 13);
	for (const [i, weight] of weights.entries()) {
		point -= weight;
		if (point < 0) {
			return BOUNDS.min + i;
		}
	}
	return BOUNDS.max;
};

afterEach(() => vi.restoreAllMocks());

const withShift = (shift: number): TeamTraits => {
	const team = teamTraitsOf();
	return { ...team, knobs: { ...team.knobs, contractYearsShift: shift } };
};

describe("ditherOf", () => {
	test("is deterministic, in [0, 1) and centered", () => {
		let sum = 0;
		for (let pid = 0; pid < PID_COUNT; pid++) {
			const value = ditherOf(pid);
			assert.strictEqual(value, ditherOf(pid));
			assert.isAtLeast(value, 0);
			assert.isBelow(value, 1);
			sum += value;
		}
		assert.closeTo(sum / PID_COUNT, 0.5, 0.01);
	});
});

describe("withTraitYears", () => {
	const demand = { amount: 5000, exp: 2023, rookie: false };

	test("no team or a zero shift returns the same object", () => {
		assert.isTrue(
			Object.is(withTraitYears(demand, 7, undefined, BOUNDS), demand),
		);
		assert.isTrue(
			Object.is(withTraitYears(demand, 7, teamTraitsOf(), BOUNDS), demand),
		);
	});

	test("a shift of 1.4 adds 1.4 years on average inside the bounds", () => {
		const team = withShift(1.4);
		let added = 0;
		for (let pid = 0; pid < PID_COUNT; pid++) {
			const result = withTraitYears(demand, pid, team, BOUNDS);
			assert.isAtLeast(result.exp, BOUNDS.min);
			assert.isAtMost(result.exp, BOUNDS.max);
			assert.strictEqual(result.amount, demand.amount);
			assert.strictEqual(result.rookie, demand.rookie);
			added += result.exp - demand.exp;
		}
		assert.closeTo(added / PID_COUNT, 1.4, 0.02);
	});

	test("clamps to the league contract length", () => {
		const long = withTraitYears({ exp: 2025 }, 3, withShift(1.5), BOUNDS);
		assert.strictEqual(long.exp, BOUNDS.max);
		const short = withTraitYears({ exp: 2021 }, 3, withShift(-1.5), BOUNDS);
		assert.strictEqual(short.exp, BOUNDS.min);
	});

	test("keeps the league mean of contract years over a realistic demand mix", () => {
		const mixes = {
			typical: [0.2, 0.2, 0.25, 0.2, 0.15],
			longHeavy: [0.05, 0.1, 0.2, 0.25, 0.4],
			shortHeavy: [0.4, 0.25, 0.2, 0.1, 0.05],
		};
		for (const weights of Object.values(mixes)) {
			let added = 0;
			let count = 0;
			for (let pid = 0; pid < PID_COUNT; pid++) {
				const exp = demandExp(pid, weights);
				for (const risk of GRID) {
					for (const cap of GRID) {
						const traits = withTraits({
							riskTolerance: risk,
							capDiscipline: cap,
						});
						const result = withTraitYears(
							{ exp },
							pid,
							teamTraitsOf(traits),
							BOUNDS,
						);
						assert.isAtLeast(result.exp, BOUNDS.min);
						assert.isAtMost(result.exp, BOUNDS.max);
						added += result.exp - exp;
						count += 1;
					}
				}
			}
			assert.closeTo(added / count, 0, MEAN_TOLERANCE);
		}
	});

	test("is deterministic per pid and never moves a deal toward the side it has no room on", () => {
		const team = withShift(1.5);
		for (let pid = 0; pid < 200; pid++) {
			const first = withTraitYears({ exp: BOUNDS.max - 1 }, pid, team, BOUNDS);
			assert.deepStrictEqual(
				first,
				withTraitYears({ exp: BOUNDS.max - 1 }, pid, team, BOUNDS),
			);
			assert.isAtMost(first.exp, BOUNDS.max);
		}
	});

	test("does not mutate the demand", () => {
		const frozen = Object.freeze({ ...demand });
		assert.doesNotThrow(() => withTraitYears(frozen, 9, withShift(1), BOUNDS));
	});
});

describe("capCeiling", () => {
	test("is the salary cap itself at neutral and without a team", () => {
		assert.isTrue(Object.is(capCeiling(SALARY_CAP, undefined), SALARY_CAP));
		assert.isTrue(
			Object.is(capCeiling(SALARY_CAP, teamTraitsOf()), SALARY_CAP),
		);
	});

	test("only tightens, never loosens", () => {
		for (const value of [0, 0.25, 0.5, 0.75, 1]) {
			const team = teamTraitsOf(withTraits({ capDiscipline: value }));
			assert.isAtMost(capCeiling(SALARY_CAP, team), SALARY_CAP);
		}
		const strict = teamTraitsOf(withTraits({ capDiscipline: 1 }));
		assert.closeTo(
			capCeiling(SALARY_CAP, strict),
			SALARY_CAP * (1 - CAP_RESERVE_MAX),
			1e-6,
		);
	});
});

describe("applyIfPositive and ageFactor", () => {
	test("never multiplies a negative or zero quantity, identity at 1", () => {
		assert.strictEqual(applyIfPositive(-3, 1.2), -3);
		assert.strictEqual(applyIfPositive(0, 1.2), 0);
		assert.isTrue(Object.is(applyIfPositive(3, 1), 3));
		assert.closeTo(applyIfPositive(3, 1.2), 3.6, 1e-12);
	});

	test("ageFactor is exactly 1 at a zero step", () => {
		assert.isTrue(Object.is(ageFactor(0, 31, 27), 1));
		assert.closeTo(ageFactor(0.1, 31, 27), Math.exp(0.4), 1e-12);
		assert.isBelow(ageFactor(0.1, 23, 27), 1);
	});
});

test("none of the helpers draw randomness", () => {
	const spy = vi.spyOn(Math, "random");
	ditherOf(5);
	withTraitYears({ exp: 2022 }, 5, withShift(1), BOUNDS);
	capCeiling(SALARY_CAP, teamTraitsOf());
	applyIfPositive(2, 1.1);
	ageFactor(0.1, 30, 27);
	assert.strictEqual(spy.mock.calls.length, 0);
});

describe("capCeiling with a market reserve", () => {
	test("no reserve leaves the ceiling where it was", () => {
		assert.strictEqual(capCeiling(SALARY_CAP, undefined, 0), SALARY_CAP);
		assert.strictEqual(
			capCeiling(SALARY_CAP, teamTraitsOf(), 0),
			capCeiling(SALARY_CAP, teamTraitsOf()),
		);
	});

	test("a small market keeps a share of the cap back, on top of what its GM keeps", () => {
		assert.closeTo(capCeiling(SALARY_CAP, undefined, 0.02), 196000, 1e-6);
		const careful = teamTraitsOf(withTraits({ capDiscipline: 1 }));
		assert.closeTo(
			capCeiling(SALARY_CAP, careful, 0.02),
			SALARY_CAP * (1 - CAP_RESERVE_MAX - 0.02),
			1e-6,
		);
	});
});

describe("maxYearsForAge", () => {
	test("a young player has no limit and an old one a short deal", () => {
		assert.strictEqual(maxYearsForAge(26), Infinity);
		assert.strictEqual(maxYearsForAge(29), 4);
		assert.strictEqual(maxYearsForAge(30), 3);
		assert.strictEqual(maxYearsForAge(32), 2);
		assert.strictEqual(maxYearsForAge(35), 1);
	});
});

describe("withTraitYears with an age guard", () => {
	const START = BOUNDS.min;
	// A pid whose dither sends a positive shift up
	const pid = Array.from({ length: PID_COUNT }, (_, i) => i).find(
		(i) => ditherOf(i) > 0.9,
	)!;
	const stretched = (age: number | undefined, exp = START + 1) =>
		withTraitYears(
			{ exp },
			pid,
			withShift(1.5),
			BOUNDS,
			age === undefined ? undefined : { age, start: START },
		).exp;

	test("without a guard a long shift adds its years", () => {
		assert.strictEqual(stretched(undefined), START + 2);
	});

	test("a young player still gets the longer deal", () => {
		assert.strictEqual(stretched(25), stretched(undefined));
	});

	test("an old player does not get a deal longer than his age allows", () => {
		assert.strictEqual(stretched(32), START + 1);
		assert.strictEqual(stretched(30, START + 2), START + 2);
	});

	test("the guard never cuts below what the player asked for", () => {
		assert.strictEqual(stretched(35, START + 2), START + 2);
	});

	test("a shorter deal is left alone", () => {
		const shorter = withTraitYears(
			{ exp: START + 2 },
			pid,
			withShift(-1.5),
			BOUNDS,
			{
				age: 35,
				start: START,
			},
		).exp;
		assert.isBelow(shorter, START + 2);
	});
});
