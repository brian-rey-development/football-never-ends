import { assert, describe, test } from "vitest";
import type { PlayByPlayEventInput, TeamNum } from "../../playByPlay.ts";
import { PlayByPlayLogger } from "./PlayByPlayLogger.ts";

const FIELD_GOAL_YARDS = 40;

const fieldGoal = (t: TeamNum): PlayByPlayEventInput => ({
	type: "fieldGoal",
	clock: 5,
	made: true,
	names: ["K"],
	t,
	yds: FIELD_GOAL_YARDS,
});

describe("finalScoringSummary", () => {
	test("drops a score a penalty took back and keeps the rest", () => {
		const logger = new PlayByPlayLogger(true);
		logger.logEvent(fieldGoal(0));
		logger.removeLastScore();
		logger.logEvent(fieldGoal(1));
		const summary = logger.finalScoringSummary();
		assert.strictEqual(summary.length, 1);
		assert.strictEqual(summary[0]!.t, 1);
	});
});
