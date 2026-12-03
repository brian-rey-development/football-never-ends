import { setScoutingLevels } from "../../../../test/setScoutingLevels.ts";
import { assert, beforeEach, describe, test } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import { PUBLIC_TID } from "@fne/football/scouting";
import { PHASE, PLAYER } from "../../../../common/constants.ts";
import develop from "../../player/develop.ts";
import generate from "../../player/generate.ts";
import { helpers } from "../../../../common/helpers.ts";
import { resetCache, resetG } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import {
	getScoutingLevel,
	getUserOvrPot,
	loadScoutingLevels,
} from "./levels.ts";
import teamGenerate from "../../team/generate.ts";

const TID = 3;
const LEVEL = 41;

beforeEach(async () => {
	resetG();
	local.scoutingLevels = new Map();
	await resetCache({
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
});

describe("scouting levels", () => {
	test("reading a team that was never loaded is an error, not a guess", () => {
		assert.throws(() => getScoutingLevel(TID), /not loaded/);
	});

	test("a level loaded in one phase is not readable in the next, but is kept", () => {
		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		setScoutingLevels({ [TID]: LEVEL });
		assert.strictEqual(getScoutingLevel(TID), LEVEL);

		g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
		assert.throws(() => getScoutingLevel(TID), /not loaded/);

		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		assert.strictEqual(getScoutingLevel(TID), LEVEL);
	});

	test("a level loaded in one season is not readable in the next", () => {
		setScoutingLevels({ [TID]: LEVEL });
		g.setWithoutSavingToDB("season", g.get("season") + 1);
		assert.throws(() => getScoutingLevel(TID), /not loaded/);
	});

	test("a different league starts empty", () => {
		setScoutingLevels({ [TID]: LEVEL });
		g.setWithoutSavingToDB("lid", g.get("lid") + 1);
		assert.throws(() => getScoutingLevel(TID), /not loaded/);
	});

	test("loading reads the team's budget level and keeps what is already loaded", async () => {
		await loadScoutingLevels([TID]);
		const level = getScoutingLevel(TID);
		assert.isNumber(level);

		setScoutingLevels({ [TID]: LEVEL });
		await loadScoutingLevels([TID]);
		assert.strictEqual(getScoutingLevel(TID), LEVEL);
	});

	test("the public perspective and a team missing from the cache use the default level", async () => {
		await loadScoutingLevels([PUBLIC_TID, 999]);
		assert.strictEqual(getScoutingLevel(PUBLIC_TID), DEFAULT_LEVEL);
		assert.strictEqual(getScoutingLevel(999), DEFAULT_LEVEL);
	});
});

describe("single ovr and pot for views", () => {
	const makeProspect = (tid: number) => {
		const p = generate(tid, 21, g.get("season"), false);
		develop(p, 0);
		return { ...p, pid: 1 };
	};

	test("pot is undefined for a player the user's team can't see the potential of", () => {
		setScoutingLevels({ [g.get("userTid")]: LEVEL });
		const p = makeProspect(PLAYER.UNDRAFTED);
		const { pot } = getUserOvrPot(p, p.ratings.at(-1)!);
		assert.isUndefined(pot);
	});

	test("pot is a number for the user's own player", () => {
		setScoutingLevels({ [g.get("userTid")]: LEVEL });
		const p = makeProspect(g.get("userTid"));
		assert.isNumber(getUserOvrPot(p, p.ratings.at(-1)!).pot);
	});
});
