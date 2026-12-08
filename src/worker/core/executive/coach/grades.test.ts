import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import { coachGrades, gradeBoard, seasonsObserved } from "./grades.ts";
import { SEASON, SEED, coachOf, tenureOf } from "../testing/coachKit.ts";

const FIELD = 20;

const field = () =>
	Array.from({ length: FIELD }, (_, i) =>
		coachOf(
			i + 1,
			{ tenures: [tenureOf(1, SEASON - 10, SEASON - 1)] },
			i / FIELD,
		),
	);

describe("seasonsObserved", () => {
	test("counts the seasons of every pro tenure and college stint", () => {
		const coach = coachOf(1, {
			tenures: [tenureOf(1, SEASON - 6, SEASON - 4), tenureOf(2, SEASON - 2)],
			collegeStints: [
				{
					ctid: 3,
					program: "State",
					startSeason: SEASON - 12,
					endSeason: SEASON - 10,
					won: 20,
					lost: 10,
				},
			],
		});
		assert.strictEqual(seasonsObserved(coach, SEASON), 3 + 3 + 3);
	});

	test("a tenure that began after the playoffs starts counting the next season", () => {
		const coach = coachOf(1, {
			tenures: [
				{ tid: 1, start: { season: SEASON, phase: PHASE.DRAFT_LOTTERY } },
			],
		});
		assert.strictEqual(seasonsObserved(coach, SEASON), 0);
		assert.strictEqual(seasonsObserved(coach, SEASON + 1), 1);
	});

	test("a coach who never worked has none", () => {
		assert.strictEqual(seasonsObserved(coachOf(1), SEASON), 0);
	});
});

describe("coachGrades", () => {
	test("gives every skill stars from one to five and a rank", () => {
		const coaches = field();
		const grades = coachGrades(coaches[0]!, coaches, SEASON, SEED);
		for (const skill of ["development", "offense", "defense"] as const) {
			assert.isAtLeast(grades[skill].stars, 1);
			assert.isAtMost(grades[skill].stars, 5);
			assert.isAtLeast(grades[skill].rank, 1);
			assert.isAtMost(grades[skill].rank, FIELD);
		}
	});

	test("the best coach of a long record gets four or five stars and the worst one or two", () => {
		const coaches = field();
		const best = coachGrades(coaches.at(-1)!, coaches, SEASON, SEED);
		const worst = coachGrades(coaches[0]!, coaches, SEASON, SEED);
		assert.isAtLeast(best.offense.stars, 4);
		assert.isAtMost(best.offense.rank, 3);
		assert.isAtMost(worst.offense.stars, 2);
		assert.isAtLeast(worst.offense.rank, FIELD - 2);
	});

	test("a coach counts once whether or not the peers include him", () => {
		const coaches = field();
		const me = coaches[3]!;
		const among = coachGrades(me, coaches, SEASON, SEED);
		const without = coaches.filter((c) => c.eid !== me.eid);
		assert.deepStrictEqual(coachGrades(me, without, SEASON, SEED), among);
		assert.deepStrictEqual(
			coachGrades(me, [...coaches].reverse(), SEASON, SEED),
			among,
		);
	});

	test("the same board gives the same grades every time", () => {
		const coaches = field();
		assert.deepStrictEqual(
			gradeBoard(coaches, SEASON, SEED),
			gradeBoard(coaches, SEASON, SEED),
		);
	});

	test("the stars split the field in fifths", () => {
		const coaches = field();
		const board = gradeBoard(coaches, SEASON, SEED);
		const counts = new Map<number, number>();
		for (const grades of board.values()) {
			counts.set(
				grades.defense.stars,
				(counts.get(grades.defense.stars) ?? 0) + 1,
			);
		}
		assert.deepStrictEqual(
			[1, 2, 3, 4, 5].map((stars) => counts.get(stars)),
			Array(5).fill(FIELD / 5),
		);
	});
});

describe("talent evaluation", () => {
	test("is graded, and a better evaluator never ranks below a much worse one", () => {
		const coaches = field().map((coach, i) => ({
			...coach,
			traits: { ...coach.traits, talentEvaluation: i / FIELD },
		}));
		const board = gradeBoard(coaches, SEASON, SEED);
		const best = board.get(coaches.at(-1)!.eid)!.talentEvaluation;
		const worst = board.get(coaches[0]!.eid)!.talentEvaluation;
		assert.isBelow(best.rank, worst.rank);
		assert.isAbove(best.stars, worst.stars);
	});
});
