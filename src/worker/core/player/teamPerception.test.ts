import { assert, beforeAll, describe, test } from "vitest";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import { PLAYER } from "../../../common/constants.ts";
import { MAX_LEVEL } from "@fne/football";
import { getReportPrecision } from "../../../common/scoutingReports.ts";
import {
	makeAiReports,
	resetG,
	withSeededRandom,
} from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import develop from "./develop.ts";
import generate from "./generate.ts";
import value from "./value.ts";
import type { Player } from "../../../common/types/player.ts";
import { createTeamPerception } from "./teamPerception.ts";

const SEASON = 2016;
const NUM_PROSPECTS = 120;
const SHARP_TID = 1;
const BLIND_TID = 2;
const USER_TID = 0;
const BLIND_LEVEL = 1;
const OVR_MEAN = 48;
const OVR_STD = 11;
const SEED = 20260101;

let prospects: Player[];

const rank = (scores: number[]) => {
	const order = scores.map((score, i) => ({ score, i }));
	order.sort((a, b) => b.score - a.score);
	const ranks: number[] = [];
	for (const [position, { i }] of order.entries()) {
		ranks[i] = position;
	}
	return ranks;
};

const rankingByTeam = (tid: number) => {
	const perceive = createTeamPerception(OVR_MEAN, OVR_STD);
	return rank(prospects.map((p) => perceive(tid, p).value));
};

const rankError = (a: number[], b: number[]) =>
	a.reduce((sum, x, i) => sum + Math.abs(x - b[i]!), 0) / a.length;

beforeAll(async () => {
	resetG();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("lid", 1);
	setScoutingLevels({
		[SHARP_TID]: MAX_LEVEL,
		[BLIND_TID]: BLIND_LEVEL,
		[USER_TID]: BLIND_LEVEL,
	});

	prospects = await withSeededRandom(SEED, () => {
		const made = [];
		for (let pid = 0; pid < NUM_PROSPECTS; pid++) {
			const p = generate(PLAYER.UNDRAFTED, 19, SEASON, false);
			develop(p, 0);
			made.push({
				...p,
				pid,
				aiScoutingReports: makeAiReports(
					SHARP_TID,
					getReportPrecision(MAX_LEVEL),
					{ season: SEASON },
				),
			});
		}
		return made;
	});
});

test("two AI teams with different scouting rank the same prospects differently", () => {
	const sharp = rankingByTeam(SHARP_TID);
	const blind = rankingByTeam(BLIND_TID);
	assert.notDeepEqual(sharp, blind);
});

test("a team ranks the same way every time", () => {
	assert.deepStrictEqual(rankingByTeam(SHARP_TID), rankingByTeam(SHARP_TID));
});

test("better scouting ranks closer to the true order", () => {
	const truth = rank(
		prospects.map((p) => value(p, { ovrMean: OVR_MEAN, ovrStd: OVR_STD })),
	);
	assert.isBelow(
		rankError(rankingByTeam(SHARP_TID), truth),
		rankError(rankingByTeam(BLIND_TID), truth),
	);
});

describe("who sees potential", () => {
	const POT_SHIFT = 12;

	const withPot = (p: Player, shift: number): Player => ({
		...p,
		ratings: p.ratings.map((row) => ({
			...row,
			pot: row.pot + shift,
		})) as Player["ratings"],
	});

	// A perception is remembered per team and player, so each variant of a player gets its own
	const perceiveWithPot = (tid: number, p: Player, shift: number) =>
		createTeamPerception(OVR_MEAN, OVR_STD)(tid, withPot(p, shift));

	test("AI teams rank prospects by their estimated potential", () => {
		const sample = prospects.slice(0, 20);
		for (const p of sample) {
			const higher = perceiveWithPot(BLIND_TID, p, POT_SHIFT);
			const lower = perceiveWithPot(BLIND_TID, p, 0);
			assert.isAbove(higher.pot, lower.pot);
			assert.isAtLeast(higher.value, lower.value);
		}
		assert.isTrue(
			sample.some(
				(p) =>
					perceiveWithPot(BLIND_TID, p, POT_SHIFT).value >
					perceiveWithPot(BLIND_TID, p, 0).value,
			),
		);
	});

	test("the user's valuation of an unscouted prospect does not depend on his potential", () => {
		for (const p of prospects.slice(0, 20)) {
			const higher = perceiveWithPot(USER_TID, p, POT_SHIFT);
			const lower = perceiveWithPot(USER_TID, p, 0);
			assert.strictEqual(higher.value, lower.value);
		}
	});
});
