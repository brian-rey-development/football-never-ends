import { afterAll, afterEach, assert, beforeAll, describe, test } from "vitest";
import { setScoutingLevels } from "../../../../test/setScoutingLevels.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { estimateRatings } from "./liveEstimator.ts";
import { PHASE, PLAYER } from "../../../../common/constants.ts";
import {
	formatRatingRange,
	knownRatingCell,
	ratingRangeCell,
} from "../../../../common/ratingRange.ts";
import type { Player } from "../../../../common/types/player.ts";
import { last } from "@fne/kernel";
import {
	makeScoutingReport,
	resetG,
	saveWorkerState,
	startAutoPlay,
} from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import develop from "../../player/develop.ts";
import generate from "../../player/generate.ts";
import { getUserEstimate } from "./levels.ts";
import { getUserValue } from "../../player/userValue.ts";

const SEASON = 2016;
const USER_TID = 0;
const AI_TID = 5;
const REPORT_PRECISION = 0.02;
const POT_SHIFT = 15;
const OVR_MEAN = 48;
const OVR_STD = 11;

let base: Player;

const withTid = (tid: number): Player => ({ ...base, tid });
const reported = (p: Player): Player => ({
	...p,
	scoutingReports: [makeScoutingReport(USER_TID, REPORT_PRECISION)],
});
const withTruePot = (p: Player, pot: number): Player => ({
	...p,
	ratings: p.ratings.map((row) => ({ ...row, pot })) as Player["ratings"],
});

const estimate = (p: Player, tid = USER_TID) =>
	estimateRatings(p, last(p.ratings), tid, DEFAULT_LEVEL, {
		purpose: "display",
	});

const aiEstimate = (p: Player, tid: number) =>
	estimateRatings(p, last(p.ratings), tid, DEFAULT_LEVEL, { purpose: "ai" });

let restoreState: () => void;

afterAll(() => {
	restoreState();
});

beforeAll(() => {
	restoreState = saveWorkerState();
	resetG();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("lid", 1);
	local.playerOvrMean = OVR_MEAN;
	local.playerOvrStd = OVR_STD;
	local.playerOvrMeanStdStale = false;
	setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL, [AI_TID]: DEFAULT_LEVEL });
	const p = generate(PLAYER.FREE_AGENT, 22, SEASON, false);
	develop(p, 0);
	base = { ...p, pid: 1 };
});

describe("hidden potential", () => {
	test("is unknown for a player the user's team neither owns nor has scouted", () => {
		const est = estimate(withTid(PLAYER.FREE_AGENT));
		assert.isFalse(est.potVisible);
		assert.isUndefined(est.potRange);
		assert.isUndefined(est.potSd);
		assert.isUndefined(est.pots);
		assert.isDefined(est.ovrRange);
	});

	test("is visible after one report, with a range", () => {
		const est = estimate(reported(withTid(PLAYER.FREE_AGENT)));
		assert.isTrue(est.potVisible);
		assert.isDefined(est.potRange);
	});

	test("a report from a different team does not reveal it", () => {
		const other = {
			...withTid(PLAYER.FREE_AGENT),
			scoutingReports: [makeScoutingReport(AI_TID, REPORT_PRECISION)],
		};
		assert.isFalse(estimate(other).potVisible);
	});

	test("is always known on the user's own roster", () => {
		const est = estimate(withTid(USER_TID));
		assert.isTrue(est.potVisible);
		assert.isDefined(est.potRange);
	});

	test("AI teams see potential when the AI decides for them", () => {
		assert.isTrue(aiEstimate(withTid(PLAYER.FREE_AGENT), AI_TID).potVisible);
	});

	test("an estimate made for display never grants AI potential", () => {
		assert.isFalse(estimate(withTid(PLAYER.FREE_AGENT), AI_TID).potVisible);
	});

	describe("while the AI plays the user's team", () => {
		const freeAgent = () => withTid(PLAYER.FREE_AGENT);

		afterEach(() => {
			local.autoPlayUntil = undefined;
			g.setWithoutSavingToDB("spectator", false);
		});

		test("the user's estimate still hides it during auto play", () => {
			startAutoPlay(SEASON + 1, PHASE.PLAYOFFS);
			assert.isFalse(
				getUserEstimate(freeAgent(), last(freeAgent().ratings)).potVisible,
			);
		});

		test("the user's estimate still hides it in spectator mode", () => {
			g.setWithoutSavingToDB("spectator", true);
			assert.isFalse(
				getUserEstimate(freeAgent(), last(freeAgent().ratings)).potVisible,
			);
		});

		test("the AI decision for the user's team sees it during auto play", () => {
			startAutoPlay(SEASON + 1, PHASE.PLAYOFFS);
			assert.isTrue(aiEstimate(freeAgent(), USER_TID).potVisible);
		});

		test("the AI decision for the user's team does not see it while the user plays", () => {
			assert.isFalse(aiEstimate(freeAgent(), USER_TID).potVisible);
		});
	});

	test("the stand-in pot does not depend on the real pot", () => {
		const p = withTid(PLAYER.FREE_AGENT);
		const high = withTruePot(p, last(p.ratings).pot + POT_SHIFT);
		const low = withTruePot(p, last(p.ratings).pot - POT_SHIFT);
		assert.strictEqual(estimate(high).pot, estimate(low).pot);
		assert.strictEqual(estimate(high).ovr, estimate(low).ovr);
	});

	test("the stand-in is not below the estimated ovr", () => {
		const est = estimate(withTid(PLAYER.FREE_AGENT));
		assert.isAtLeast(est.pot, est.ovr);
	});

	test("the user's value for an unknown player ignores his real pot", () => {
		const p = withTid(PLAYER.FREE_AGENT);
		const high = withTruePot(p, last(p.ratings).pot + POT_SHIFT);
		const low = withTruePot(p, last(p.ratings).pot - POT_SHIFT);
		assert.strictEqual(getUserValue(high), getUserValue(low));
	});

	test("the user's value uses the real pot once the player is scouted", () => {
		const p = reported(withTid(PLAYER.FREE_AGENT));
		const high = withTruePot(p, 95);
		const low = withTruePot(p, 40);
		assert.isAbove(getUserValue(high), getUserValue(low));
	});
});

describe("unknown rating formatting", () => {
	test("shows ? and sorts without a value", () => {
		assert.strictEqual(formatRatingRange(undefined, undefined), "?");
		const cell = ratingRangeCell(undefined, undefined);
		assert.strictEqual(cell.value, "?");
		assert.isUndefined(cell.sortValue);
		assert.deepStrictEqual(knownRatingCell(undefined), {
			value: "?",
			sortValue: undefined,
			searchValue: undefined,
		});
	});

	test("known ratings format as before", () => {
		assert.strictEqual(formatRatingRange(50, [40, 60]), "40-60");
		assert.strictEqual(formatRatingRange(50, [48, 52]), "50");
		assert.strictEqual(knownRatingCell(50), 50);
	});
});
