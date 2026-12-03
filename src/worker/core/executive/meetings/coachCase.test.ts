import { assert, beforeEach, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { ExecutiveTenure } from "../../../../common/executiveTypes.ts";
import type { MeetingCoachCase } from "../../../../common/meetingsTypes.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import type { JobSeason } from "../kernel/jobRecord.ts";
import { approachBlockOf, type BlockContext } from "./blocks.ts";
import { coachCaseOf } from "./coachCase.ts";
import { acceptance } from "./outcome.ts";
import { context } from "../testing/meetingPeople.ts";

const SEASON = 2030;
const TID = 3;
const GAMES = 17;

const tenure = (start: number): ExecutiveTenure => ({
	tid: TID,
	start: { season: start, phase: PHASE.PRESEASON },
});

const row = (
	season: number,
	won: number,
	lost: number,
	playoffRoundsWon = -1,
): JobSeason => ({
	tid: TID,
	season,
	won,
	lost,
	tied: 0,
	playoffRoundsWon,
	numPlayoffRounds: 4,
});

const block = (coachCase: MeetingCoachCase): BlockContext => ({
	...context().block,
	coachCase,
});

describe("what an owner weighs before firing the head coach", () => {
	beforeEach(() => {
		helpers.resetG();
		g.setWithoutSavingToDB("season", SEASON);
		g.setWithoutSavingToDB("startingSeason", 2026);
		g.setWithoutSavingToDB("numGames", GAMES);
	});

	test("a coach inside a first season with the team is new, whatever the record", () => {
		const fresh = coachCaseOf(tenure(SEASON), [row(SEASON, 0, 9)]);
		assert.isTrue(fresh.isNew);
		assert.strictEqual(
			approachBlockOf("coachJob", "fire", block(fresh)),
			"coachNew",
		);
		assert.isUndefined(approachBlockOf("coachJob", "keep", block(fresh)));
	});

	test("a full season of games ends the honeymoon", () => {
		const second = coachCaseOf(tenure(SEASON - 1), [
			row(SEASON - 1, 5, 12),
			row(SEASON, 1, 4),
		]);
		assert.isFalse(second.isNew);
		assert.isUndefined(approachBlockOf("coachJob", "fire", block(second)));
	});

	test("a coach from before the league's first season is past the honeymoon", () => {
		const founding = coachCaseOf(tenure(2020), [row(SEASON, 1, 3)]);
		assert.isFalse(founding.isNew);
	});

	test("a winning record over a full season protects the coach", () => {
		const winner = coachCaseOf(tenure(SEASON - 2), [
			row(SEASON - 2, 12, 5),
			row(SEASON - 1, 11, 6),
		]);
		assert.isTrue(winner.winning);
		assert.strictEqual(
			approachBlockOf("coachJob", "fire", block(winner)),
			"coachWinning",
		);
	});

	test("a playoff team this season protects the coach", () => {
		const inPlayoffs = coachCaseOf(tenure(SEASON - 3), [
			row(SEASON - 1, 4, 13),
			row(SEASON, 9, 8, 0),
		]);
		assert.isTrue(inPlayoffs.winning);
	});

	test("a losing coach past the first season can be raised", () => {
		const loser = coachCaseOf(tenure(SEASON - 2), [
			row(SEASON - 2, 6, 11),
			row(SEASON - 1, 5, 12),
		]);
		assert.isFalse(loser.isNew);
		assert.isFalse(loser.winning);
		assert.strictEqual(loser.won, 11);
		assert.strictEqual(loser.lost, 23);
	});

	test("the worse the coach's record with the team, the likelier the owner agrees to a firing", () => {
		const odds = (coachRecord: number) =>
			acceptance({
				topic: "coachJob",
				approach: "fire",
				signals: { coachRecord },
				phase: "offseason",
			});
		assert.isAbove(odds(-0.6), odds(0));
		assert.isBelow(odds(0), 0.5);
	});
});
