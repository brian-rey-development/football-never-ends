import * as fakeIndexedDB from "fake-indexeddb";
import { afterAll, assert, beforeAll, describe, test, vi } from "vitest";
import { defaultGameAttributes } from "../../common/defaultGameAttributes.ts";
import { LEAGUE_DATABASE_VERSION, PHASE } from "../../common/constants.ts";
import type { GmExecutive } from "../../common/executiveTypes.ts";
import { last } from "@fne/kernel";
import { parseJSON } from "../../worker/api/leagueFileUpload.ts";
import g from "../../worker/util/g.ts";
import helpers from "../../worker/util/helpers.ts";
import { getDefaultSettings } from "../../worker/views/newLeague.ts";
import { resetG, saveGlobals } from "../helpers.ts";
import connectMeta from "../../worker/db/connectMeta.ts";
import { idb } from "../../worker/db/idb.ts";
import { SafeIdb } from "../../worker/db/SafeIdb.ts";
import makeExportStream from "../../ui/util/makeExportStream.ts";
import { local } from "../../ui/util/local.ts";
import type { LeagueDBStoreNames } from "../../common/leagueDb.ts";
import { createStream } from "../../worker/core/league/createStream/index.ts";
import loadGameAttributes from "../../worker/core/league/loadGameAttributes.ts";
import remove from "../../worker/core/league/remove.ts";

vi.mock("../../ui/util/toWorker.ts", () => import("../toWorkerStub.ts"));

// The idb library needs these to exist globally. IDBKeyRange is not here because it's already set globally in all tests.
const IDB_GLOBALS = [
	"IDBCursor",
	"IDBCursorWithValue",
	"IDBDatabase",
	"IDBIndex",
	"IDBObjectStore",
	"IDBOpenDBRequest",
	"IDBRequest",
	"IDBTransaction",
] as const;

const SOURCE_LID = 0;
const IMPORTED_LID = 1;
const STARTING_SEASON = 2016;
const KEPT_KEYS = new Set<LeagueDBStoreNames>(["executives"]);

const FILE_EIDS = new Set([0, 1]);
const REPLACING_EID = 2000;

const makeExecutive = (eid: number, tid: number): GmExecutive => ({
	eid,
	role: "gm",
	firstName: "Test",
	lastName: `GmExecutive${eid}`,
	gender: "male",
	born: { year: 1970 + eid },
	background: "analytics",
	archetype: "opportunist",
	traits: {
		version: 1,
		winNow: 0.4,
		pickValue: 0.6,
		riskTolerance: 0.5,
		capDiscipline: 0.7,
		activity: 0.3,
		endowment: 0.2,
		candor: 0.8,
		positional: { QB: 1, OL: 0, DL: 0, LB: 0, DB: 0, SKILL: 0, ST: 0 },
	},
	voice: {
		sentenceParts: 2,
		formality: 0.5,
		bluntness: 0.5,
		tics: ["look"],
		ticRate: 0.1,
	},
	tenures: [
		{ tid, start: { season: STARTING_SEASON, phase: PHASE.PRESEASON } },
	],
	memories: [
		{
			kind: "trade",
			season: STARTING_SEASON,
			week: 3,
			intensity: 0.5,
			valence: 1,
			pids: [1, 2],
			dpids: [],
		},
	],
	quotes: [],
});

const createLeague = async (
	lid: number,
	leagueData: ReadableStream | Record<string, unknown>,
) => {
	await createStream(leagueData, {
		confs: last(defaultGameAttributes.confs).value,
		divs: last(defaultGameAttributes.divs).value,
		fromFile: {
			gameAttributes: undefined,
			hasRookieContracts: true,
			maxGid: undefined,
			startingSeason: undefined,
			teams: undefined,
			version: LEAGUE_DATABASE_VERSION,
		},
		keptKeys: KEPT_KEYS,
		lid,
		name: `Executives ${lid}`,
		setLeagueCreationStatus: () => {},
		settings: getDefaultSettings(),
		shuffleRosters: false,
		startingSeasonFromInput: String(STARTING_SEASON),
		teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
		tid: 0,
	});
	await loadGameAttributes();
};

let restoreGlobals: () => void;

beforeAll(() => {
	restoreGlobals = saveGlobals(["indexedDB", ...IDB_GLOBALS]);
	for (const name of IDB_GLOBALS) {
		Reflect.set(globalThis, name, fakeIndexedDB[name]);
	}
	globalThis.indexedDB = new fakeIndexedDB.IDBFactory();

	// Test files in a project share a worker. Other files close idb.meta and leave the closed connection cached, leave a mocked idb.league, and leave a lid in g, which makes removing a league close that mock.
	idb.meta = new SafeIdb(connectMeta);
	idb.league = undefined as never;
	resetG();
	g.setWithoutSavingToDB("lid", undefined as never);
});

afterAll(() => {
	// The last test removes its leagues, so later files must not find idb pointing at them
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	restoreGlobals();
});

const readStream = async (stream: ReadableStream<string>) => {
	const reader = stream.getReader();
	let text = "";
	while (true) {
		const { value, done } = await reader.read();
		if (done) {
			return text;
		}
		text += value;
	}
};

// The tests are steps of one story on one league, each starting from what the one before left, so shuffling does not apply
describe("with a league that has executives", { shuffle: false }, () => {
	const executives = [makeExecutive(0, 1), makeExecutive(1, 2)];

	beforeAll(async () => {
		await createLeague(SOURCE_LID, { executives });
	});

	afterAll(async () => {
		await remove(SOURCE_LID);
		await remove(IMPORTED_LID);
	});

	test("the cache loads executives from the league file", async () => {
		const loaded = (await idb.cache.executives.getAll()).filter((row) =>
			FILE_EIDS.has(row.eid),
		);
		assert.deepStrictEqual(loaded, executives);
	});

	test("the cache flushes executives to IndexedDB", async () => {
		const changed = { ...makeExecutive(1, 2), lastName: "Changed" };
		await idb.cache.executives.put(changed);
		await idb.cache.executives.put(makeExecutive(REPLACING_EID, 1));
		await idb.cache.executives.delete(0);
		await idb.cache.flush();

		const rows = await idb.league.getAll("executives");
		const eids = new Set(rows.map((row) => row.eid));
		assert.isFalse(eids.has(0));
		assert.isTrue(eids.has(REPLACING_EID));
		assert.strictEqual(rows.find((row) => row.eid === 1)?.lastName, "Changed");
	});

	test("an export and import round trip keeps the executives", async () => {
		const before = await idb.league.getAll("executives");
		assert.isAbove(before.length, 0);

		local.setState({ lid: SOURCE_LID });
		const exported = await readStream(
			await makeExportStream(["executives"], { compressed: true }),
		);
		assert.strictEqual(JSON.parse(exported).version, LEAGUE_DATABASE_VERSION);

		// R19, an export is the user stepping outside the game, so it keeps the hidden fields. Views strip them.
		const exportedRows: GmExecutive[] = JSON.parse(exported).executives;
		assert.strictEqual(exportedRows.length, before.length);
		const withMemories = exportedRows.filter((row) =>
			row.lastName.startsWith("GmExecutive"),
		);
		assert.isAbove(withMemories.length, 0);
		for (const row of withMemories) {
			assert.property(row, "traits");
			assert.property(row, "archetype");
			assert.property(row, "voice");
			assert.isArray(row.memories);
			assert.isAbove(row.memories.length, 0);
			assert.strictEqual(row.traits.winNow, 0.4);
		}

		const parsed = new Response(exported)
			.body!.pipeThrough(new TextDecoderStream())
			.pipeThrough(parseJSON());
		await createLeague(IMPORTED_LID, parsed);
		assert.strictEqual(g.get("lid"), IMPORTED_LID);
		assert.deepStrictEqual(await idb.league.getAll("executives"), before);
		assert.deepStrictEqual(await idb.cache.executives.getAll(), before);
	});
});
