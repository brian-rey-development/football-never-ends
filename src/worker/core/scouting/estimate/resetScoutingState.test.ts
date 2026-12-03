import { assert, beforeEach, test } from "vitest";
import { PLAYER } from "../../../../common/constants.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { resetG } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import generate from "../../player/generate.ts";
import develop from "../../player/develop.ts";
import { last } from "@fne/kernel";
import {
	estimateRatings,
	memoizedEstimate,
	resetScoutingState,
} from "./liveEstimator.ts";

const SEASON = 2016;
const USER_TID = 0;
const LID = 41;

beforeEach(() => {
	resetG();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("userTids", [USER_TID]);
	g.setWithoutSavingToDB("lid", LID);
	resetScoutingState();
});

test("resetScoutingState empties the estimates, timelines and leans the live estimator kept", () => {
	const p = { ...generate(PLAYER.FREE_AGENT, 24, SEASON, false), pid: 1 };
	develop(p, 0);
	estimateRatings(p, last(p.ratings), USER_TID, DEFAULT_LEVEL, {
		purpose: "display",
	});
	assert.isAbove(memoizedEstimate.size(), 0);
	assert.isAbove(memoizedEstimate.caches.timelines.size(), 0);

	resetScoutingState();

	assert.strictEqual(memoizedEstimate.size(), 0);
	assert.strictEqual(memoizedEstimate.caches.timelines.size(), 0);
});
