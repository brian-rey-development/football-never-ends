import { afterEach, assert, beforeEach, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import { resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import develop from "../player/develop.ts";
import { getUserEstimate } from "../scouting/estimate/levels.ts";
import { processTeam } from "./loadTeams.ts";
import generate from "../player/generate.ts";

const TEAM_SIZE = 12;

const cacheWithoutLeague = new Proxy(
	{},
	{
		get: () => {
			throw new Error("An exhibition game has no league cache");
		},
	},
);

let savedCache: typeof idb.cache;

beforeEach(() => {
	resetG();
	savedCache = idb.cache;
	local.scoutingLevels = new Map();
});

afterEach(() => {
	idb.cache = savedCache;
});

test("an exhibition game loads a team without a league cache or a scouting level", async () => {
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("userTids", [0, 1]);
	const players = [];
	for (let i = 0; i < TEAM_SIZE; i++) {
		const p = generate(0, 25, g.get("season") - 3, true);
		develop(p, 0);
		players.push({ ...p, pid: i });
	}
	idb.cache = cacheWithoutLeague as typeof idb.cache;

	const t = await processTeam(
		{ tid: 0, playThroughInjuries: [0, 4] },
		{ won: 0, lost: 0, tied: 0, otl: 0, cid: 0, did: 0 },
		players,
	);
	assert.isNumber(t.ovr);
	assert.strictEqual(local.scoutingLevels.size, 0);

	const row = players[0]!.ratings.at(-1)!;
	assert.strictEqual(getUserEstimate(players[0]!, row).ovr, row.ovr);
});
