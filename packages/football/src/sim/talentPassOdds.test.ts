import { assert, describe, test } from "vitest";
import {
	MAX_TALENT_PASS_ODDS,
	MIN_TALENT_PASS_ODDS,
	talentPassOdds,
	talentShift,
	type DefenseComposites,
	type OffenseComposites,
} from "./talentPassOdds.ts";

const NEUTRAL = 0.6;
const AVERAGE_QB = 0.55;
const average: OffenseComposites = {
	receiving: 0.45,
	passBlocking: 0.45,
	rushing: 0.6,
	runBlocking: 0.6,
};
const defense: DefenseComposites = {
	passRushing: 0.5,
	passCoverage: 0.5,
	runStopping: 0.5,
};

const odds = (offense: OffenseComposites, qbFactor: number | undefined) =>
	talentPassOdds({ qbFactor, offense, defense, neutral: NEUTRAL });

describe("talentPassOdds", () => {
	test("a passing team leans to the pass and a running team to the run", () => {
		const base = odds(average, AVERAGE_QB);
		const passers = odds(
			{ ...average, receiving: 0.5, passBlocking: 0.5 },
			0.65,
		);
		const runners = odds(
			{ ...average, rushing: 0.7, runBlocking: 0.7 },
			AVERAGE_QB,
		);
		assert.isAbove(passers, base);
		assert.isBelow(runners, base);
	});

	test("stays within the talent bounds", () => {
		const best = odds(
			{ ...average, receiving: 1, passBlocking: 1, rushing: 0 },
			1,
		);
		const worst = odds(
			{ ...average, receiving: 0, passBlocking: 0, rushing: 1 },
			0,
		);
		assert.strictEqual(best, MAX_TALENT_PASS_ODDS);
		assert.strictEqual(worst, MIN_TALENT_PASS_ODDS);
	});

	test("a missing quarterback lowers the pass tendency", () => {
		assert.isBelow(odds(average, undefined), odds(average, AVERAGE_QB));
	});

	test("falls back to the neutral odds when nothing is known", () => {
		const nothing = {
			receiving: 0,
			passBlocking: 0,
			rushing: 0,
			runBlocking: 0,
		};
		const strongDefense = { passRushing: 1, passCoverage: 1, runStopping: 1 };
		assert.strictEqual(
			talentPassOdds({
				qbFactor: undefined,
				offense: nothing,
				defense: strongDefense,
				neutral: NEUTRAL,
			}),
			NEUTRAL,
		);
	});
});

describe("talentShift", () => {
	const options = { neutralPassOdds: 0.6, weight: 0.5, maxShift: 0.25 };

	test("is zero for a neutral team and signed by talent", () => {
		assert.strictEqual(talentShift({ ...options, talentPassOdds: 0.6 }), 0);
		assert.isAbove(talentShift({ ...options, talentPassOdds: 0.65 }), 0);
		assert.isBelow(talentShift({ ...options, talentPassOdds: 0.45 }), 0);
	});

	test("is bounded so talent cannot flatten the situation", () => {
		assert.strictEqual(talentShift({ ...options, talentPassOdds: 0.99 }), 0.25);
		assert.strictEqual(
			talentShift({ ...options, talentPassOdds: 0.01 }),
			-0.25,
		);
	});
});
