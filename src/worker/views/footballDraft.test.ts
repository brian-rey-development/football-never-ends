import { assert, beforeAll, describe, test } from "vitest";
import { PHASE, PLAYER } from "../../common/constants.ts";
import { resetCache, resetG } from "../../test/helpers.ts";
import { loadUserScoutingLevel } from "../core/scouting/estimate/levels.ts";
import g from "../util/g.ts";
import { classOf } from "./footballDraft.ts";
import generate from "../core/player/generate.ts";

const PROSPECT_AGE = 21;

const collegeLeague = async (on: boolean) => {
	g.setWithoutSavingToDB("collegeLeague", on);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	await loadUserScoutingLevel();
};

const keptProspect = (season: number) => ({
	...generate(PLAYER.UNDRAFTED, PROSPECT_AGE, season, false),
	pid: 1,
});

beforeAll(async () => {
	resetG();
	await resetCache({});
});

describe("a draft class on the scouting board", () => {
	test("is still in college while its college season is played, even when a few prospects from before were kept", async () => {
		await collegeLeague(true);
		const season = g.get("season");
		const shaped = classOf([keptProspect(season)], season, new Map());
		assert.isTrue(shaped.inCollege);
		assert.lengthOf(shaped.prospects, 1);
	});

	test("is not in college when the college league is off", async () => {
		await collegeLeague(false);
		const season = g.get("season");
		assert.isFalse(classOf([], season, new Map()).inCollege);
	});
});
