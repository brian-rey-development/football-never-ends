import { assert, beforeEach, describe, test } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import { PLAYER } from "../../../common/constants.ts";
import { last } from "@fne/kernel";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import develop from "./develop.ts";
import generate from "./generate.ts";
import getLeaders from "./getLeaders.ts";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";

const SEASON = 2016;
const PID = 1;

const makePlayer = () => {
	const p = generate(PLAYER.FREE_AGENT, 25, SEASON - 3, false);
	develop(p, 0);
	return { ...p, pid: PID, tid: 3 };
};

beforeEach(() => {
	resetG();
	g.setWithoutSavingToDB("season", SEASON + 1);
	local.playerOvrMeanStdStale = true;
	setScoutingLevels({ [g.get("userTid")]: DEFAULT_LEVEL });
});

const loadLeaders = async () => {
	const p = makePlayer();
	const row = last(p.ratings) as unknown as Record<string, number>;
	await resetCache({ players: [p] });
	await idb.cache.seasonLeaders.put({
		season: row.season!,
		age: 99,
		regularSeason: {},
		playoffs: {},
		combined: {},
		ratings: { ovr: row.ovr, pot: row.pot },
	});
	return (await getLeaders(p))[row.season!];
};

describe("rating leaders", () => {
	test("are hidden while the user only sees estimates", async () => {
		const leaders = await loadLeaders();
		assert.strictEqual(leaders?.ratings.size, 0);
	});

	test("are shown against the true maxima in god mode", async () => {
		g.setWithoutSavingToDB("godMode", true);
		const leaders = await loadLeaders();
		assert.isTrue(leaders?.ratings.has("ovr"));
	});

	test("are shown against the true maxima in multi team mode", async () => {
		g.setWithoutSavingToDB("userTids", [0, 1]);
		const leaders = await loadLeaders();
		assert.isTrue(leaders?.ratings.has("ovr"));
	});
});
