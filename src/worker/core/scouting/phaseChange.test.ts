import { afterAll, assert, beforeEach, test } from "vitest";
import type { UpdateEvents } from "../../../common/types/updateEvents.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { mockIDBLeague, resetCache, resetG } from "../../../test/helpers.ts";
import connectMeta from "../../db/connectMeta.ts";
import { idb } from "../../db/idb.ts";
import { SafeIdb } from "../../db/SafeIdb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import finalize from "../phase/finalize.ts";
import develop from "../player/develop.ts";
import scoutingReportsView from "../../views/scoutingReports.ts";
import { getUserOvrPot } from "./estimate/levels.ts";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import playerGenerate from "../player/generate.ts";
import teamGenerate from "../team/generate.ts";

const USER_TID = 0;
const PROSPECT_PID = 7;

beforeEach(async () => {
	resetG();
	g.setWithoutSavingToDB("lid", 1);
	g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
	local.scoutingLevels.clear();
	const p = playerGenerate(PLAYER.UNDRAFTED, 21, g.get("season"), false);
	develop(p, 0);
	await resetCache({
		players: [{ ...p, pid: PROSPECT_PID }],
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
	idb.league = mockIDBLeague();
	idb.meta = {
		get: () => Promise.resolve(undefined),
		put: () => Promise.resolve(undefined),
		getAll: () => Promise.resolve([]),
	} as unknown as typeof idb.meta;
	setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL });
});

// Test files of a project share a worker, so the next file to create a league must not find the meta database mocked
afterAll(() => {
	idb.meta = new SafeIdb(connectMeta);
});

test("a phase change from the playoffs to the draft lottery leaves the user's level loaded for the new phase", async () => {
	await finalize(PHASE.DRAFT_LOTTERY, {}, { updateEvents: [] });
	assert.strictEqual(g.get("phase"), PHASE.DRAFT_LOTTERY);

	const p = (await idb.cache.players.get(PROSPECT_PID))!;
	const row = p.ratings.at(-1)!;
	assert.doesNotThrow(() => getUserOvrPot(p, row));

	const view = await scoutingReportsView.load({
		inputs: {},
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	});
	assert.isDefined(view);
});

test("a phase change that delivers a report tells the views", async () => {
	const { default: scouting } = await import("./index.ts");
	await scouting.requestReport(PROSPECT_PID);

	const updateEvents: UpdateEvents = [];
	await finalize(PHASE.DRAFT_LOTTERY, {}, { updateEvents });
	assert.include(updateEvents, "scoutingReport");
	assert.include(updateEvents, "newPhase");
});
