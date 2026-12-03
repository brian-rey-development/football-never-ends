import { assert, describe, test } from "vitest";
import type { CoachExecutive } from "../../../../common/executiveTypes.ts";
import {
	fillCoachVacancies,
	FOUNDING_POOL_SIZE,
	type CoachHiring,
} from "./market.ts";
import {
	EMPTY_MARKET,
	NEUTRAL_NEED,
	type MarketContext,
} from "./marketContext.ts";
import { POOL_MAX, POOL_MIN, poolOf } from "./pool.ts";
import { HIRED_RAPPORT } from "./rapport.ts";
import {
	AT,
	SEASON,
	coachOf,
	staffInput,
	tenureOf,
} from "../testing/coachKit.ts";

const VACANCIES = [1, 4, 7, 9, 12];
const FIRST_EID = 1000;

const poolCoaches = (count: number, level = 0.5) =>
	Array.from({ length: count }, (_, i) => coachOf(i + 1, {}, level));

const apply = (
	coaches: readonly CoachExecutive[],
	hiring: CoachHiring,
): CoachExecutive[] => {
	const moved = new Map(hiring.moved.map((c) => [c.eid, c]));
	const removed = new Set(hiring.removed);
	return [
		...coaches
			.filter((c) => !removed.has(c.eid))
			.map((c) => moved.get(c.eid) ?? c),
		...hiring.created,
	];
};

const hiredOn = (coaches: readonly CoachExecutive[], tid: number) =>
	coaches.filter((c) =>
		c.tenures.some((t) => t.end === undefined && t.tid === tid),
	);

const hire = (
	coaches: readonly CoachExecutive[],
	tids = VACANCIES,
	context: MarketContext = EMPTY_MARKET,
	seed?: number,
) =>
	fillCoachVacancies(
		staffInput({
			firstEid: FIRST_EID,
			...(seed === undefined ? {} : { seed }),
		}),
		tids,
		coaches,
		context,
	);

describe("the founding league", () => {
	test("gets a new coach for every team and its pool", () => {
		const hiring = fillCoachVacancies(
			staffInput({ founding: true }),
			VACANCIES,
			[],
		);
		assert.lengthOf(hiring.created, VACANCIES.length + FOUNDING_POOL_SIZE);
		assert.lengthOf(hiring.moved, 0);
		assert.lengthOf(hiring.removed, 0);
	});
});

describe("filling vacancies", () => {
	test("every vacancy gets exactly one coach with an open tenure that starts now", () => {
		const coaches = poolCoaches(12);
		const after = apply(coaches, hire(coaches));
		for (const tid of VACANCIES) {
			const [coach, ...extra] = hiredOn(after, tid);
			assert.lengthOf(extra, 0, `team ${tid}`);
			const tenure = coach!.tenures.at(-1)!;
			assert.deepStrictEqual(tenure.start, AT);
			assert.strictEqual(tenure.reviewedFrom, SEASON);
			assert.strictEqual(tenure.rapport, HIRED_RAPPORT);
		}
	});

	test("fills them even with an empty pool, from new coordinators", () => {
		const after = apply([], hire([]));
		for (const tid of VACANCIES) {
			assert.lengthOf(hiredOn(after, tid), 1);
		}
	});

	test("nobody gets two jobs and new people get new eids", () => {
		const coaches = poolCoaches(12);
		const after = apply(coaches, hire(coaches));
		const eids = after.map((c) => c.eid);
		assert.strictEqual(new Set(eids).size, eids.length);
		const employed = after.filter((c) =>
			c.tenures.some((t) => t.end === undefined),
		);
		assert.lengthOf(employed, VACANCIES.length);
		assert.isTrue(hire(coaches).created.every((c) => c.eid >= FIRST_EID));
	});

	test("the best reputation gets the job when there is one vacancy", () => {
		const star = coachOf(
			50,
			{
				tenures: [
					{ ...tenureOf(2, SEASON - 12, SEASON - 2), endReason: "fired" },
				],
			},
			0.95,
		);
		const coaches = [...poolCoaches(12, 0.35), star];
		const context: MarketContext = {
			...EMPTY_MARKET,
			seasons: new Map([
				[
					star.eid,
					Array.from({ length: 10 }, (_, i) => ({
						tid: 2,
						season: SEASON - 12 + i,
						won: 13,
						lost: 4,
						tied: 0,
						playoffRoundsWon: 1,
						numPlayoffRounds: 4,
					})),
				],
			]),
		};
		const after = apply(coaches, hire(coaches, [5], context));
		assert.strictEqual(hiredOn(after, 5)[0]!.eid, star.eid);
	});

	test("a team does not take back the coach it just let go", () => {
		const star = coachOf(
			50,
			{ tenures: [{ ...tenureOf(5, SEASON - 4, SEASON), endReason: "fired" }] },
			0.99,
		);
		const coaches = [...poolCoaches(12, 0.3), star];
		const after = apply(coaches, hire(coaches, [5]));
		assert.notStrictEqual(hiredOn(after, 5)[0]!.eid, star.eid);
	});

	test("an ambitious owner leans toward the proven record more than a patient one", () => {
		const proven = coachOf(
			60,
			{
				tenures: [
					{ ...tenureOf(2, SEASON - 10, SEASON - 2), endReason: "fired" },
				],
			},
			0.5,
		);
		const rows = Array.from({ length: 8 }, (_, i) => ({
			tid: 2,
			season: SEASON - 10 + i,
			won: 12,
			lost: 5,
			tied: 0,
			playoffRoundsWon: 0,
			numPlayoffRounds: 4,
		}));
		const picked = (ambition: number) => {
			let wins = 0;
			for (let seed = 1; seed <= 40; seed++) {
				const coaches = [...poolCoaches(10, 0.5), proven];
				const context: MarketContext = {
					seasons: new Map([[proven.eid, rows]]),
					teams: new Map([[5, { ...NEUTRAL_NEED, ambition }]]),
					college: [],
				};
				const after = apply(coaches, hire(coaches, [5], context, seed));
				wins += hiredOn(after, 5)[0]!.eid === proven.eid ? 1 : 0;
			}
			return wins;
		};
		assert.isAbove(picked(1), picked(0));
	});

	test("a young roster favors a teacher more than an old one does", () => {
		const teacher = coachOf(70, { archetype: "teacher" }, 0.5);
		const other = coachOf(71, { archetype: "gameManager" }, 0.5);
		const teacherJobs = (meanAge: number) => {
			let jobs = 0;
			for (let seed = 1; seed <= 60; seed++) {
				const context: MarketContext = {
					...EMPTY_MARKET,
					teams: new Map([[5, { ...NEUTRAL_NEED, meanAge }]]),
				};
				const people = [teacher, other];
				const after = apply(people, hire(people, [5], context, seed));
				jobs += hiredOn(after, 5)[0]!.eid === teacher.eid ? 1 : 0;
			}
			return jobs;
		};
		assert.isAbove(teacherJobs(24), teacherJobs(30));
	});

	test("a top college coach can take a pro job and keeps his college record", () => {
		const context: MarketContext = {
			...EMPTY_MARKET,
			college: [
				{
					ctid: 3,
					program: "Eastern State",
					coach: "Pat O'Hara",
					startSeason: SEASON - 9,
					won: 100,
					lost: 8,
				},
			],
		};
		let hired: CoachExecutive | undefined;
		for (let seed = 1; seed <= 20 && !hired; seed++) {
			const hiring = hire([], [5], context, seed);
			hired = hiring.created.find((c) => c.collegeStints.length > 0);
		}
		assert.isDefined(hired);
		assert.strictEqual(hired!.firstName, "Pat");
		assert.strictEqual(hired!.lastName, "O'Hara");
		assert.strictEqual(hired!.background, "collegeHeadCoach");
		assert.deepStrictEqual(hired!.collegeStints[0], {
			ctid: 3,
			program: "Eastern State",
			startSeason: SEASON - 9,
			endSeason: SEASON,
			won: 100,
			lost: 8,
		});
		assert.strictEqual(hired!.tenures[0]!.tid, 5);
		assert.isAtLeast(hired!.eid, FIRST_EID);
	});
});

describe("the pool", () => {
	test("stays between its bounds when it starts too small", () => {
		const coaches = poolCoaches(2);
		const after = apply(coaches, hire(coaches, [5]));
		const size = poolOf(after, SEASON).length;
		assert.isAtLeast(size, POOL_MIN);
		assert.isAtMost(size, POOL_MAX);
	});

	test("stays between its bounds when it starts too large", () => {
		const coaches = poolCoaches(POOL_MAX + 15);
		const after = apply(coaches, hire(coaches, [5]));
		const size = poolOf(after, SEASON).length;
		assert.isAtLeast(size, POOL_MIN);
		assert.isAtMost(size, POOL_MAX);
	});

	test("a refresh with no vacancy tops up a thin pool and trims a fat one", () => {
		const thin = poolCoaches(3);
		assert.isAtLeast(
			poolOf(apply(thin, hire(thin, [])), SEASON).length,
			POOL_MIN,
		);
		const fat = poolCoaches(POOL_MAX + 6);
		assert.isAtMost(poolOf(apply(fat, hire(fat, [])), SEASON).length, POOL_MAX);
	});

	test("only people nobody ever employed are deleted", () => {
		const veterans = Array.from({ length: POOL_MAX + 5 }, (_, i) =>
			coachOf(100 + i, {
				tenures: [
					{ ...tenureOf(2, SEASON - 4, SEASON - 1), endReason: "fired" },
				],
			}),
		);
		const rookies = poolCoaches(10);
		const hiring = hire([...veterans, ...rookies], [5]);
		const veteranIds = new Set(veterans.map((c) => c.eid));
		assert.isTrue(hiring.removed.every((eid) => !veteranIds.has(eid)));
	});

	test("coaches who aged out and never worked are cleared away", () => {
		const aged = coachOf(80, { born: { year: SEASON - 80 } });
		assert.include(hire([aged, ...poolCoaches(12)], [5]).removed, 80);
	});

	test("coaches who retired or are out of the pool for good are never hired", () => {
		const retired = coachOf(
			90,
			{
				tenures: [
					{ ...tenureOf(2, SEASON - 6, SEASON - 1), endReason: "retired" },
				],
			},
			0.99,
		);
		const after = apply([retired], hire([retired], [5]));
		assert.notStrictEqual(hiredOn(after, 5)[0]!.eid, retired.eid);
	});
});

describe("seeded choices", () => {
	test("the same league and seed make the same hires", () => {
		const coaches = poolCoaches(14);
		assert.deepStrictEqual(hire(coaches), hire(coaches));
	});

	test("another seed makes different hires", () => {
		const coaches = poolCoaches(20);
		const a = hire(coaches, VACANCIES, EMPTY_MARKET, 1);
		const b = hire(coaches, VACANCIES, EMPTY_MARKET, 2);
		assert.notDeepEqual(a, b);
	});
});
