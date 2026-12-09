import { assert, describe, test } from "vitest";
import { reputationOf, recordScore } from "./reputation.ts";
import { SEASON, SEED, coachOf, tenureOf } from "../testing/coachKit.ts";
import type { JobSeason } from "../kernel/jobRecord.ts";
import type { CoachExecutive } from "../../../../common/executiveTypes.ts";
import { setTraitMode } from "../testing/switches.ts";

const TID = 3;
const FIRST = SEASON - 10;

const rows = (won: number, seasons = 4): JobSeason[] =>
	Array.from({ length: seasons }, (_, i) => ({
		tid: TID,
		season: FIRST + i,
		won,
		lost: 17 - won,
		tied: 0,
		playoffRoundsWon: -1,
		numPlayoffRounds: 4,
	}));

const veteran = () =>
	coachOf(5, { tenures: [tenureOf(TID, FIRST, FIRST + 3)] }, 0.5);

describe("recordScore", () => {
	test("is even with no games and moves less than a full record with few", () => {
		assert.strictEqual(recordScore({ won: 0, lost: 0, tied: 0 }), 0.5);
		const few = recordScore({ won: 10, lost: 0, tied: 0 });
		const many = recordScore({ won: 100, lost: 0, tied: 0 });
		assert.isAbove(few, 0.5);
		assert.isBelow(few, many);
		assert.isBelow(many, 1);
	});
});

describe("reputationOf", () => {
	test("a winning record raises it and a losing one lowers it", () => {
		const coach = veteran();
		const winner = reputationOf(coach, rows(13), SEASON, SEED);
		const loser = reputationOf(coach, rows(4), SEASON, SEED);
		assert.isAbove(winner.reputation, loser.reputation);
		assert.isAbove(winner.recordScore, 0.5);
		assert.isBelow(loser.recordScore, 0.5);
	});

	test("a coach with no record sits on the middle of the record scale", () => {
		assert.strictEqual(
			reputationOf(coachOf(9), [], SEASON, SEED).recordScore,
			0.5,
		);
	});

	test("rows outside his tenures do not count", () => {
		const elsewhere = rows(15).map((row) => ({ ...row, tid: 9 }));
		assert.strictEqual(
			reputationOf(veteran(), elsewhere, SEASON, SEED).recordScore,
			0.5,
		);
	});

	test("college seasons count toward the record", () => {
		const coach = coachOf(6, {
			collegeStints: [
				{
					ctid: 1,
					program: "State",
					startSeason: FIRST,
					endSeason: FIRST + 4,
					won: 55,
					lost: 5,
				},
			],
		});
		assert.isAbove(reputationOf(coach, [], SEASON, SEED).recordScore, 0.6);
	});

	test("better skills read higher once there are seasons to read them from", () => {
		const base = { tenures: [tenureOf(TID, FIRST, FIRST + 8)] };
		const strong = reputationOf(coachOf(7, base, 0.9), [], SEASON, SEED);
		const weak = reputationOf(coachOf(8, base, 0.1), [], SEASON, SEED);
		assert.isAbove(strong.reputation, weak.reputation);
	});

	test("a drawn league rates the graded skills and one without traits keeps the old three", () => {
		const base = coachOf(7, { tenures: [tenureOf(TID, FIRST, FIRST + 8)] });
		const rate = (traits: Partial<CoachExecutive["traits"]>) =>
			reputationOf(
				{ ...base, traits: { ...base.traits, ...traits } },
				[],
				SEASON,
				SEED,
			).reputation;
		assert.strictEqual(rate({ offense: 0.9, defense: 0.9 }), rate({}));
		assert.isAbove(rate({ discipline: 0.9 }), rate({}));
		assert.isAbove(rate({ talentEvaluation: 0.9 }), rate({}));
		assert.isAbove(rate({ gameManagement: 0.9 }), rate({}));
		setTraitMode("neutral");
		try {
			assert.strictEqual(rate({ discipline: 0.9 }), rate({}));
			assert.strictEqual(rate({ talentEvaluation: 0.9 }), rate({}));
			assert.strictEqual(rate({ gameManagement: 0.9 }), rate({}));
			assert.isAbove(rate({ offense: 0.9, defense: 0.9 }), rate({}));
		} finally {
			setTraitMode("drawn");
		}
	});

	test("is stable", () => {
		const coach = veteran();
		assert.deepStrictEqual(
			reputationOf(coach, rows(9), SEASON, SEED),
			reputationOf(coach, rows(9), SEASON, SEED),
		);
	});
});
