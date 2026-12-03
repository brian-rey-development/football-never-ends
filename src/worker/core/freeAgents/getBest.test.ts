import { assert, beforeAll, test } from "vitest";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import { MAX_LEVEL } from "@fne/football";
import { PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import develop from "../player/develop.ts";
import { loadTeamPerception } from "../player/teamPerception.ts";
import getBest from "./getBest.ts";
import generate from "../player/generate.ts";
import updateValues from "../player/updateValues.ts";

const SHARP_TID = 3;
const BLIND_TID = 4;
const BLIND_LEVEL = 1;
const NUM_FREE_AGENTS = 80;
const NUM_ROSTER = 45;
const NUM_PICKS = 12;

let roster: Player[];
let freeAgents: Player[];

const makePlayers = async (tid: number, count: number, firstPid: number) => {
	const players: Player[] = [];
	for (let i = 0; i < count; i++) {
		const p = generate(tid, 22 + (i % 10), g.get("season") - 2, true);
		develop(p, 0);
		await updateValues(p);
		players.push({ ...p, pid: firstPid + i });
	}
	return players;
};

// The order in which a team would sign the free agents if it could sign all of them
const getSigningOrder = async (tid: number) => {
	const perceive = await loadTeamPerception([tid]);
	let pool = freeAgents;
	const order: number[] = [];
	for (let i = 0; i < NUM_PICKS; i++) {
		const best = getBest(roster, pool, undefined, (p) =>
			perceive(tid, p as Player),
		);
		if (!best) {
			break;
		}
		order.push((best as Player).pid);
		pool = pool.filter((p) => p !== best);
	}
	return order;
};

beforeAll(async () => {
	resetG();
	local.playerOvrMean = 48;
	local.playerOvrStd = 11;
	local.playerOvrMeanStdStale = false;
	setScoutingLevels({ [SHARP_TID]: MAX_LEVEL, [BLIND_TID]: BLIND_LEVEL });
	roster = await makePlayers(SHARP_TID, NUM_ROSTER, 0);
	freeAgents = await makePlayers(PLAYER.FREE_AGENT, NUM_FREE_AGENTS, 1000);
});

test("free agency ranking differs by the signing team's perspective", async () => {
	const sharp = await getSigningOrder(SHARP_TID);
	const blind = await getSigningOrder(BLIND_TID);
	assert.strictEqual(sharp.length, NUM_PICKS);
	assert.notDeepEqual(sharp, blind);
});

test("a team ranks free agents the same way every time", async () => {
	assert.deepStrictEqual(
		await getSigningOrder(SHARP_TID),
		await getSigningOrder(SHARP_TID),
	);
});
