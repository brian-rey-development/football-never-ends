import { assert, describe, test } from "vitest";
import {
	draftTargets,
	type Pick,
	type Rookie,
	type Windows,
} from "./draftTargets.ts";

const WINDOWS: Windows = {
	draft: { first: 2020, last: 2021 },
	outcome: { first: 2010, last: 2011 },
	prior: { first: 2000, last: 2001 },
};

let nextPick = 1;
const pick = (overrides: Partial<Pick> = {}): Pick => ({
	season: 2020,
	round: 1,
	pick: nextPick++,
	position: "QB",
	college: "Alabama",
	age: 22,
	careerValue: 10,
	seasonsStarted: 3,
	...overrides,
});

const many = (n: number, overrides: Partial<Pick>) =>
	Array.from({ length: n }, () => pick(overrides));

const targets = (picks: Pick[], rookies: Rookie[] = []) =>
	draftTargets(picks, rookies, WINDOWS);

describe("ageShare", () => {
	test("splits picks by age and ignores a missing age", () => {
		const t = targets([
			pick({ age: 21 }),
			pick({ age: 22 }),
			pick({ age: 23 }),
			pick({ age: 25 }),
			pick({ age: null }),
		]);
		assert.deepEqual(t.ageShare, {
			"21": 0.25,
			"22": 0.25,
			"23": 0.25,
			"24plus": 0.25,
		});
	});

	test("counts a 20 year old with the 21 year olds", () => {
		const t = targets([pick({ age: 20 }), pick({ age: 22 })]);
		assert.strictEqual(t.ageShare["21"], 0.5);
	});

	test("ignores picks outside the draft window", () => {
		const t = targets([pick({ age: 21 }), pick({ season: 2019, age: 24 })]);
		assert.strictEqual(t.ageShare["21"], 1);
	});
});

describe("picksPerDraft", () => {
	test("averages over the seasons of the window", () => {
		const t = targets([...many(3, {}), ...many(5, { season: 2021 })]);
		assert.strictEqual(t.picksPerDraft, 4);
	});
});

describe("outsideTopTierShare", () => {
	test("counts lower-tier schools and ignores an empty college", () => {
		const t = targets([
			pick({ college: "Alabama" }),
			pick({ college: "Boston Col." }),
			pick({ college: "North Dakota State" }),
			pick({ college: "" }),
		]);
		assert.closeTo(t.outsideTopTierShare, 1 / 3, 1e-12);
	});
});

describe("concentration", () => {
	test("is the share of picks from the most productive programs", () => {
		const colleges = Array.from({ length: 11 }, (_, i) => `School ${i}`);
		const t = targets([
			...many(9, { college: "Alabama" }),
			...colleges.map((college) => pick({ college })),
		]);
		assert.strictEqual(t.concentration.top10, 18 / 20);
		assert.strictEqual(t.concentration.top25, 1);
	});
});

describe("decadePersistence", () => {
	test("is 1 when programs keep their share of picks", () => {
		const decade = (season: number, scale: number) => [
			...many(3 * scale, { season, college: "Alabama" }),
			...many(2 * scale, { season, college: "Georgia" }),
			...many(scale, { season, college: "Iowa" }),
		];
		const t = targets([...decade(2000, 1), ...decade(2020, 2)]);
		assert.closeTo(t.decadePersistence ?? 0, 1, 1e-12);
	});
});

describe("positionMixPersistence", () => {
	test("needs programs with enough picks in both windows", () => {
		const t = targets(many(5, {}));
		assert.strictEqual(t.positionMixPersistence.programs, 0);
		assert.isNull(t.positionMixPersistence.passGame);
	});

	test("is 1 when each program keeps its mix", () => {
		const program = (college: string, passers: number) =>
			[2000, 2020].flatMap((season) => [
				...many(passers, { season, college, position: "QB" }),
				...many(30 - passers, { season, college, position: "DT" }),
			]);
		const t = targets([
			...program("Alabama", 5),
			...program("Georgia", 10),
			...program("Iowa", 20),
		]);
		assert.strictEqual(t.positionMixPersistence.programs, 3);
		assert.closeTo(t.positionMixPersistence.passGame ?? 0, 1, 1e-12);
	});
});

describe("orderVsCareer", () => {
	const outcome = (pickNumber: number, careerValue: number | null) =>
		pick({ season: 2010, pick: pickNumber, careerValue });

	test("is the rank correlation between draft order and career value", () => {
		const t = targets([
			outcome(1, 9),
			outcome(2, 5),
			outcome(3, 0),
			outcome(4, 0),
			outcome(5, null),
		]);
		assert.strictEqual(t.orderVsCareer.all?.toFixed(4), "0.9487");
	});

	test("reports a position only with enough picks", () => {
		const t = targets([outcome(1, 9), outcome(2, 5), outcome(3, 0)]);
		assert.deepEqual(t.orderVsCareer.byPosition, {});
	});
});

describe("outcomesByRound", () => {
	test("ignores a pick with no record of seasons started", () => {
		const t = targets([
			pick({ season: 2010, seasonsStarted: 3 }),
			pick({ season: 2010, seasonsStarted: 0 }),
			pick({ season: 2010, seasonsStarted: null }),
		]);
		assert.deepEqual(t.outcomesByRound, [
			{ round: 1, n: 2, startedThree: 0.5, neverStarted: 0.5 },
		]);
	});
});

describe("undraftedRookiesPerYear", () => {
	test("averages undrafted rookies over the seasons that have rookies", () => {
		const rookies: Rookie[] = [
			{ rookieSeason: 2020, drafted: false },
			{ rookieSeason: 2020, drafted: true },
			{ rookieSeason: 2021, drafted: false },
			{ rookieSeason: 2021, drafted: false },
			{ rookieSeason: 2021, drafted: false },
			{ rookieSeason: 2019, drafted: false },
		];
		assert.strictEqual(targets([pick()], rookies).undraftedRookiesPerYear, 2);
	});
});
