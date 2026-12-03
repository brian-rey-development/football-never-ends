import { afterAll, assert, beforeAll, beforeEach, expect, test } from "vitest";
import type { AllStars } from "../../common/types/allStar.ts";
import { closeFakeLeague, openFakeLeague } from "../../test/fakeLeague.ts";
import { resetCache } from "../../test/helpers.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import allStarHistory from "./allStarHistory.ts";
import allStarTeams from "./allStarTeams.ts";
import generate from "../core/player/generate.ts";

const SEASON = 2015;
const PID = 7;

// What a league saved before the All-Star draft and the contests were removed carries in its allStars store
const legacyRow = (): AllStars =>
	({
		season: SEASON,
		teamNames: ["Team A", "Team B"],
		teams: [
			[{ pid: PID, tid: 0, name: "Captain A" }],
			[{ pid: 8, tid: 1, name: "Captain B" }],
		],
		remaining: [],
		finalized: true,
		type: "draft",
		gid: 4,
		score: [21, 17],
		overtimes: 0,
		mvp: { pid: PID, tid: 0, name: "Captain A" },
		dunk: {
			players: [{ pid: PID, tid: 0, name: "Captain A" }],
			rounds: [],
			controlling: [],
			winner: 0,
			pidsTall: [1, 2],
			pidsShort: [3, 4],
		},
		three: {
			players: [{ pid: PID, tid: 0, name: "Captain A" }],
			rounds: [],
			winner: 0,
		},
	}) as unknown as AllStars;

beforeAll(async () => {
	await openFakeLeague(1);
});

afterAll(() => {
	closeFakeLeague();
});

beforeEach(async () => {
	await resetCache({});
	g.setWithoutSavingToDB("season", SEASON + 1);
	const p = generate(0, 25, SEASON, true);
	const ratings: [(typeof p.ratings)[number]] = [
		{ ...p.ratings[0], season: SEASON },
	];
	await idb.league.put("players", { ...p, pid: PID, tid: 0, ratings });
	await idb.league.put("allStars", legacyRow());
});

test("the history lists a saved draft-type game and ignores the contest data", async () => {
	const view = await allStarHistory.load({
		inputs: {},
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	});

	const rows = (view as { allAllStars: Record<string, unknown>[] }).allAllStars;
	assert.strictEqual(rows.length, 1);
	assert.strictEqual(rows[0]!.season, SEASON);
	assert.deepEqual(rows[0]!.score, [21, 17]);
	expect(rows[0]).not.toHaveProperty("dunk");
	expect(rows[0]).not.toHaveProperty("three");
});

test("the teams page shows a saved draft-type game as plain rosters", async () => {
	const view = await allStarTeams.load({
		inputs: { season: SEASON },
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	});

	const data = view as {
		teamNames: [string, string];
		teams: { pid: number }[][];
		finalized: boolean;
	};
	assert.deepEqual(data.teamNames, ["Team A", "Team B"]);
	assert.strictEqual(data.finalized, true);
	assert.deepEqual(
		data.teams[0]!.map((p) => p.pid),
		[PID],
	);
});
