import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { EventBBGM } from "../../../common/types/events.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import { cleanup } from "../../../test/smoke-helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { openTestLeague } from "../executive/testing/testLeague.ts";
import sign from "./sign.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../test/timeouts.ts";

const TID = 1;

beforeAll(openTestLeague, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

const phaseOf = (event: EventBBGM) =>
	event.type === "freeAgent" ||
	event.type === "reSigned" ||
	event.type === "trade"
		? event.phase
		: undefined;

const signAt = async (phase: Phase, resigning: boolean) => {
	const [first] = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);
	const p: Player = {
		...first!,
		draft: { ...first!.draft, year: resigning ? 0 : g.get("season") - 5 },
	};
	const previous = g.get("phase");
	g.setWithoutSavingToDB("phase", phase);
	try {
		const eid = await sign(
			p,
			TID,
			{ amount: 1000, exp: g.get("season") + 2 },
			phase,
		);
		return (await idb.cache.events.get(eid))!;
	} finally {
		g.setWithoutSavingToDB("phase", previous);
	}
};

describe("sign logs the phase it happened in", () => {
	test("a free agent signing", async () => {
		const event = await signAt(PHASE.FREE_AGENCY, false);
		assert.strictEqual(event.type, "freeAgent");
		assert.strictEqual(phaseOf(event), PHASE.FREE_AGENCY);
	});

	test("a free agent signing during the regular season", async () => {
		const event = await signAt(PHASE.REGULAR_SEASON, false);
		assert.strictEqual(event.type, "freeAgent");
		assert.strictEqual(phaseOf(event), PHASE.REGULAR_SEASON);
	});

	test("a re-sign", async () => {
		const event = await signAt(PHASE.RESIGN_PLAYERS, true);
		assert.strictEqual(event.type, "reSigned");
		assert.strictEqual(phaseOf(event), PHASE.RESIGN_PLAYERS);
	});
});
