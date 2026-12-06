import { makeSeededRandom, meanOr } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import {
	DEEP_THROW_START,
	NEUTRAL,
	completionProbability,
	drawAirYards,
	drawYardsAfterCatch,
	interceptionMatchupFactor,
	MATCHUP_FACTOR_RANGE,
	interceptionMultiplier,
	sackMatchupFactor,
	shiftQuantile,
	type CompletionInput,
} from "./passModel.ts";
import { YARDAGE_FIT } from "../generated/yardageFit.ts";

const mean = (xs: readonly number[]) => meanOr(xs, Number.NaN);

const DRAWS = 4000;
const SEED = 12345;
const OPEN_FIELD = 60;
const MAX_AIR_YARDS = 100;
const TOLERANCE = 0.02;
const DEEP_TOLERANCE = 0.04;
const MIN_AIR_YARDS = -25;
const NEUTRAL_RECEIVER = {
	speed: NEUTRAL.receiverSpeed,
	rushing: NEUTRAL.receiverRushing,
};

const neutralPass: CompletionInput = {
	airYds: 8,
	yardsToGoal: OPEN_FIELD,
	qbAccuracy: NEUTRAL.qbAccuracy,
	qbDeep: NEUTRAL.qbDeep,
	qbVision: NEUTRAL.qbVision,
	receiverCatching: NEUTRAL.receiverCatching,
	receiverOpen: NEUTRAL.receiverOpen,
	coverage: NEUTRAL.coverage,
	protection: NEUTRAL.protection,
};

const airMean = (
	down: number,
	toGo: number,
	ratings = { qbDeep: NEUTRAL.qbDeep, receiverOpen: NEUTRAL.receiverOpen },
) => {
	const rand = makeSeededRandom(SEED);
	return mean(
		Array.from({ length: DRAWS }, () =>
			drawAirYards({ down, toGo, yardsToGoal: OPEN_FIELD, ...ratings }, rand),
		),
	);
};

describe("drawAirYards", () => {
	test("draws stay inside realistic bounds", () => {
		const rand = makeSeededRandom(SEED);
		for (let i = 0; i < DRAWS; i += 1) {
			const air = drawAirYards(
				{
					down: 1 + (i % 4),
					toGo: 1 + (i % 20),
					yardsToGoal: OPEN_FIELD,
					qbDeep: 1,
					receiverOpen: 1,
				},
				rand,
			);
			assert.isAtLeast(air, MIN_AIR_YARDS);
			assert.isAtMost(air, MAX_AIR_YARDS);
		}
	});

	test("extreme random numbers hit the ends of the fitted range", () => {
		const input = {
			down: 1,
			yardsToGoal: OPEN_FIELD,
			toGo: 10,
			qbDeep: NEUTRAL.qbDeep,
			receiverOpen: NEUTRAL.receiverOpen,
		};
		const low = drawAirYards(input, () => 0);
		const high = drawAirYards(input, () => 1);
		assert.isBelow(low, 0);
		assert.isAbove(high, 40);
	});

	test("long yardage on third down is thrown deeper than a short one", () => {
		assert.isAbove(airMean(3, 10), airMean(3, 2) + 2);
	});

	test("a better deep passer and a better route runner throw deeper", () => {
		const base = airMean(1, 10);
		const better = airMean(1, 10, { qbDeep: 0.9, receiverOpen: 0.8 });
		assert.isAbove(better, base);
	});

	test("average depth on early downs is near the NFL fit", () => {
		const table = YARDAGE_FIT.pass.airYards[0]!.quantiles;
		const nflMedian = table[Math.floor(table.length / 2)]!;
		const rand = makeSeededRandom(SEED);
		const draws = Array.from({ length: DRAWS }, () =>
			drawAirYards(
				{
					down: 1,
					yardsToGoal: OPEN_FIELD,
					toGo: 10,
					qbDeep: NEUTRAL.qbDeep,
					receiverOpen: NEUTRAL.receiverOpen,
				},
				rand,
			),
		).sort((a, b) => a - b);
		assert.approximately(draws[DRAWS / 2]!, nflMedian, 1);
	});
});

describe("completionProbability", () => {
	test("falls with depth for a fixed quarterback beyond the short game", () => {
		const at = (airYds: number) =>
			completionProbability({ ...neutralPass, airYds });
		assert.isAbove(at(2), at(12));
		assert.isAbove(at(12), at(25));
		assert.isAbove(at(25), at(40));
	});

	test("a more accurate quarterback completes more at equal depth", () => {
		for (const airYds of [-2, 5, 15, 30]) {
			const worse = completionProbability({
				...neutralPass,
				airYds,
				qbAccuracy: 0.55,
			});
			const better = completionProbability({
				...neutralPass,
				airYds,
				qbAccuracy: 0.85,
			});
			assert.isAbove(better, worse);
		}
	});

	test("deep accuracy matters more on deep throws than short ones", () => {
		const gain = (airYds: number) =>
			completionProbability({ ...neutralPass, airYds, qbDeep: 0.9 }) -
			completionProbability({ ...neutralPass, airYds, qbDeep: 0.5 });
		assert.isAbove(gain(30), gain(2));
	});

	test("coverage lowers and protection raises the probability", () => {
		const base = completionProbability(neutralPass);
		assert.isBelow(
			completionProbability({ ...neutralPass, coverage: 0.75 }),
			base,
		);
		assert.isAbove(
			completionProbability({ ...neutralPass, protection: 1.3 }),
			base,
		);
	});

	test("league average ratings reproduce the NFL curve", () => {
		const { knots, rates } = YARDAGE_FIT.pass.completionRate;
		knots.forEach((airYds, i) => {
			const p = completionProbability({ ...neutralPass, airYds });
			const tolerance = airYds >= DEEP_THROW_START ? DEEP_TOLERANCE : TOLERANCE;
			assert.approximately(p, rates[i]!, tolerance, `air yards ${airYds}`);
		});
	});

	test("stays inside the probability bounds", () => {
		const high = completionProbability({
			...neutralPass,
			qbAccuracy: 5,
			protection: 9,
		});
		const low = completionProbability({
			...neutralPass,
			qbAccuracy: -5,
			coverage: 9,
		});
		assert.isAtMost(high, 0.97);
		assert.isAtLeast(low, 0.01);
	});
});

describe("interceptionMultiplier", () => {
	test("deep throws are intercepted more often than short ones", () => {
		assert.isAbove(interceptionMultiplier(30), interceptionMultiplier(10));
		assert.isAbove(interceptionMultiplier(10), interceptionMultiplier(0));
	});
});

describe("sackMatchupFactor and interceptionMatchupFactor", () => {
	const GOOD_PROTECTION = 1.3;
	const GOOD_COVERAGE = 0.75;
	const RATIO = 1.25;
	const EXTREME_LOW = 0.01;
	const EXTREME_HIGH = 100;

	test("the factors are the weights as powers of the matchup over its neutral value", () => {
		assert.closeTo(
			sackMatchupFactor(NEUTRAL.protection * RATIO),
			RATIO ** -0.75,
			1e-9,
		);
		assert.closeTo(
			interceptionMatchupFactor(
				NEUTRAL.teamCoverage * RATIO,
				NEUTRAL.protection,
			),
			RATIO ** 1.8,
			1e-9,
		);
		assert.closeTo(
			interceptionMatchupFactor(
				NEUTRAL.teamCoverage,
				NEUTRAL.protection * RATIO,
			),
			RATIO ** -0.75,
			1e-9,
		);
		assert.closeTo(
			interceptionMatchupFactor(
				NEUTRAL.teamCoverage * RATIO,
				NEUTRAL.protection * RATIO,
			),
			RATIO ** (1.8 - 0.75),
			1e-9,
		);
	});

	test("an extreme roster is held to the factor range", () => {
		const { min, max } = MATCHUP_FACTOR_RANGE;
		assert.strictEqual(sackMatchupFactor(EXTREME_LOW), max);
		assert.strictEqual(sackMatchupFactor(EXTREME_HIGH), min);
		assert.strictEqual(
			interceptionMatchupFactor(EXTREME_HIGH, EXTREME_LOW),
			max,
		);
		assert.strictEqual(
			interceptionMatchupFactor(EXTREME_LOW, EXTREME_HIGH),
			min,
		);
	});

	test("better protection lowers both chances", () => {
		assert.isBelow(sackMatchupFactor(GOOD_PROTECTION), 1);
		assert.isBelow(
			interceptionMatchupFactor(NEUTRAL.teamCoverage, GOOD_PROTECTION),
			1,
		);
	});

	test("better team coverage raises the interception chance", () => {
		assert.isAbove(
			interceptionMatchupFactor(GOOD_COVERAGE, NEUTRAL.protection),
			1,
		);
	});

	test("zero, NaN and infinite matchups stay finite and positive", () => {
		for (const value of [0, Number.NaN, Infinity]) {
			for (const factor of [
				sackMatchupFactor(value),
				interceptionMatchupFactor(value, NEUTRAL.protection),
				interceptionMatchupFactor(NEUTRAL.teamCoverage, value),
			]) {
				assert.isTrue(Number.isFinite(factor), `${value}`);
				assert.isAbove(factor, 0, `${value}`);
			}
		}
	});
});

describe("drawYardsAfterCatch", () => {
	const yacDraws = (airYds: number, receiver = NEUTRAL_RECEIVER) => {
		const rand = makeSeededRandom(SEED);
		return Array.from({ length: DRAWS }, () =>
			drawYardsAfterCatch(airYds, receiver, rand),
		);
	};

	test("draws stay inside the fitted range, including a breakaway tail", () => {
		const all = [-5, 3, 8, 12, 17, 30].flatMap((air) => yacDraws(air));
		assert.isAtLeast(Math.min(...all), -15);
		assert.isAtMost(Math.max(...all), 100);
		assert.isAbove(Math.max(...yacDraws(3)), 30);
	});

	test("short throws get more yards after the catch than medium ones", () => {
		assert.isAbove(mean(yacDraws(-3)), mean(yacDraws(12)));
	});

	test("faster and more elusive receivers gain more", () => {
		const slow = mean(yacDraws(5, { speed: 0.3, rushing: 0.25 }));
		const fast = mean(yacDraws(5, { speed: 0.8, rushing: 0.6 }));
		assert.isAbove(fast, slow);
	});
});

const ratingKeys = [
	"qbAccuracy",
	"qbDeep",
	"qbVision",
	"receiverCatching",
	"receiverOpen",
	"coverage",
	"protection",
] as const;

const withAll = (value: number): CompletionInput => ({
	...neutralPass,
	...Object.fromEntries(ratingKeys.map((k) => [k, value])),
});

describe("non-finite and extreme composites", () => {
	test("zero, NaN and infinite ratings keep the completion probability bounded", () => {
		for (const value of [0, Number.NaN, Infinity, -Infinity, 1e9]) {
			const p = completionProbability(withAll(value));
			assert.isTrue(Number.isFinite(p), `${value}`);
			assert.isAtLeast(p, 0.01, `${value}`);
			assert.isAtMost(p, 0.97, `${value}`);
		}
	});

	test("a zero coverage or protection ratio does not blow up", () => {
		for (const key of ["coverage", "protection"] as const) {
			for (const value of [0, Number.NaN, Infinity]) {
				const p = completionProbability({ ...neutralPass, [key]: value });
				assert.isTrue(Number.isFinite(p), `${key} ${value}`);
			}
		}
	});

	test("a NaN rating acts as the league average", () => {
		assert.closeTo(
			completionProbability(withAll(Number.NaN)),
			completionProbability(neutralPass),
			1e-9,
		);
	});

	test("air yards and catches stay finite for zero and NaN ratings", () => {
		for (const value of [0, Number.NaN, Infinity]) {
			const air = drawAirYards(
				{
					down: 1,
					toGo: 10,
					yardsToGoal: OPEN_FIELD,
					qbDeep: value,
					receiverOpen: value,
				},
				makeSeededRandom(SEED),
			);
			assert.isTrue(Number.isFinite(air), `air ${value}`);
			const yac = drawYardsAfterCatch(
				8,
				{ speed: value, rushing: value },
				makeSeededRandom(SEED),
			);
			assert.isTrue(Number.isFinite(yac), `yac ${value}`);
		}
	});
});

describe("shiftQuantile", () => {
	test("a non-finite shift leaves the quantile where it was", () => {
		for (const shift of [Number.NaN, Infinity, -Infinity]) {
			const shifted = shiftQuantile(0.5, shift);
			assert.isTrue(Number.isFinite(shifted));
			assert.isAtLeast(shifted, 0);
			assert.isAtMost(shifted, 1);
		}
		assert.strictEqual(shiftQuantile(0.5, Number.NaN), 0.5);
	});

	test("keeps the ends and moves the middle", () => {
		assert.strictEqual(shiftQuantile(0, 1), 0);
		assert.strictEqual(shiftQuantile(1, 1), 1);
		assert.isAbove(shiftQuantile(0.5, 1), 0.5);
		assert.isBelow(shiftQuantile(0.5, -1), 0.5);
	});
});

describe("the completion spread", () => {
	const SPREAD_DRAWS = 100_000;
	const RATING_SD = 0.2;
	const SPREAD_TOLERANCE = 0.015;

	const gauss = (rand: () => number) =>
		Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

	// Ratings spread around the league's neutral values as much as the game's passers, receivers and coverages, about 0.6 log-odds in all
	const spreadPass = (rand: () => number, airYds: number): CompletionInput => {
		const around = (neutral: number) => neutral + RATING_SD * gauss(rand);
		const ratio = (neutral: number) =>
			neutral * Math.exp(RATING_SD * gauss(rand));
		return {
			...neutralPass,
			airYds,
			qbAccuracy: around(NEUTRAL.qbAccuracy),
			qbDeep: around(NEUTRAL.qbDeep),
			qbVision: around(NEUTRAL.qbVision),
			receiverCatching: around(NEUTRAL.receiverCatching),
			receiverOpen: around(NEUTRAL.receiverOpen),
			coverage: ratio(NEUTRAL.coverage),
			protection: ratio(NEUTRAL.protection),
		};
	};

	test("averaged over a league's spread of ratings, a pass completes at the NFL rate of its depth", () => {
		const knots: readonly number[] = YARDAGE_FIT.pass.completionRate.knots;
		const { rates } = YARDAGE_FIT.pass.completionRate;
		const rand = makeSeededRandom(SEED);
		for (const knot of [-4, 1, 7, 13]) {
			const draws = Array.from({ length: SPREAD_DRAWS }, () =>
				completionProbability(spreadPass(rand, knot)),
			);
			const nfl = rates[knots.indexOf(knot)]!;
			assert.approximately(mean(draws), nfl, SPREAD_TOLERANCE, `${knot}`);
		}
	});
});
