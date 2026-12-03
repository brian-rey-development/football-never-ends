import { assert, beforeEach, describe, test } from "vitest";
import { PLAYER } from "../../../../common/constants.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { createTimelineStore, MAX_TIMELINES } from "@fne/football/scouting";
import { getSdContext } from "./liveEstimator.ts";
import { getReportPrecision } from "../../../../common/scoutingReports.ts";
import { makeScoutingReport, resetG } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import develop from "../../player/develop.ts";
import generate from "../../player/generate.ts";
const SEASON = 2016;
const USER_TID = 0;
const FIRST_LID = 40;

const makeReported = (pid: number) => {
	const p = generate(PLAYER.FREE_AGENT, 24, SEASON, false);
	develop(p, 0);
	return {
		...p,
		pid,
		scoutingReports: [
			makeScoutingReport(USER_TID, getReportPrecision(DEFAULT_LEVEL)),
		],
	};
};

describe("timelines kept for what teams know", () => {
	let timelines = createTimelineStore();

	beforeEach(() => {
		timelines = createTimelineStore();
		resetG();
		g.setWithoutSavingToDB("season", SEASON);
		g.setWithoutSavingToDB("userTids", [USER_TID]);
		g.setWithoutSavingToDB("lid", FIRST_LID);
		timelines.get(
			getSdContext(
				{ ...generate(PLAYER.FREE_AGENT, 24, SEASON, false), pid: 0 },
				USER_TID,
				DEFAULT_LEVEL,
				"display",
			),
		);
	});

	const touch = (pid: number) => {
		const p = makeReported(pid);
		timelines.get(getSdContext(p, USER_TID, DEFAULT_LEVEL, "display"));
	};

	test("a player with reports has a timeline of his own, and the count stays bounded", () => {
		const total = 2 * MAX_TIMELINES + 1;
		const template = makeReported(1);
		for (let pid = 1; pid <= total; pid++) {
			timelines.get(
				getSdContext({ ...template, pid }, USER_TID, DEFAULT_LEVEL, "display"),
			);
		}
		assert.isAtLeast(timelines.size(), MAX_TIMELINES);
		assert.isAtMost(timelines.size(), 2 * MAX_TIMELINES);
	});

	test("another league starts with none", () => {
		touch(1);
		touch(2);
		assert.isAtLeast(timelines.size(), 2);
		g.setWithoutSavingToDB("lid", FIRST_LID + 1);
		touch(3);
		assert.strictEqual(timelines.size(), 1);
	});
});
