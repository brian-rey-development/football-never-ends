import { assert, beforeAll, describe, test, vi } from "vitest";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { helpers } from "../../../common/helpers.ts";
import { resetCache, resetG, seedMathRandom } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import college from "../college/index.ts";
import getPickValues from "./getPickValues.ts";
import playerGenerate from "../player/generate.ts";
import teamGenerate from "../team/generate.ts";

const PROJECTED = [90, 70, 50, 30];
const KEPT = 2;

const SEED = 7;
const NUM_PROSPECTS = 40;
const FAKE_VALUE = 99;

const makeProspects = (season: number) =>
	Array.from({ length: NUM_PROSPECTS }, () =>
		playerGenerate(PLAYER.UNDRAFTED, 21, season, false),
	);

const load = async (inflate: boolean, kept = NUM_PROSPECTS) => {
	const season = g.get("season");
	const restore = seedMathRandom(SEED);
	const prospects = makeProspects(season).slice(0, kept);
	restore();
	await resetCache({
		players: prospects.map((p) => (inflate ? { ...p, value: FAKE_VALUE } : p)),
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
	await idb.cache.draftPicks.add({
		tid: 1,
		originalTid: 1,
		round: 1,
		pick: 0,
		season,
	});
	local.playerOvrMeanStdStale = true;
	return getPickValues();
};

beforeAll(() => {
	resetG();
});

describe("pick values", () => {
	test("do not move with the true value of the prospects", async () => {
		const honest = await load(false);
		const inflated = await load(true);
		assert.deepStrictEqual(inflated, honest);
	});

	test("of a class still in college count what the league expects of it beside the few prospects that were kept", async () => {
		g.setWithoutSavingToDB("collegeLeague", true);
		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		const projection = vi
			.spyOn(college, "projectedValues")
			.mockImplementation((seasons) =>
				Promise.resolve(new Map(seasons.map((season) => [season, PROJECTED]))),
			);
		const values = (await load(false, KEPT))[g.get("season")]!;
		projection.mockRestore();
		g.setWithoutSavingToDB("collegeLeague", false);
		assert.lengthOf(values, PROJECTED.length + KEPT);
		assert.includeMembers(values, PROJECTED);
		assert.deepStrictEqual(
			values,
			values.toSorted((a, b) => b - a),
		);
	});
});
