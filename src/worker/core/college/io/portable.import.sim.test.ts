import * as fakeIndexedDB from "fake-indexeddb";
import { afterAll, assert, beforeAll, test } from "vitest";
import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import {
	COLLEGE_PID_BASE,
	LEAGUE_DATABASE_VERSION,
} from "../../../../common/constants.ts";
import { last } from "@fne/kernel";
import { resetG, saveGlobals } from "../../../../test/helpers.ts";
import { COLLEGE_STORE_NAMES } from "../../../../common/storeDefs.ts";
import connectMeta from "../../../db/connectMeta.ts";
import { idb } from "../../../db/idb.ts";
import { SafeIdb } from "../../../db/SafeIdb.ts";
import type { LeagueDBStoreNames } from "../../../../common/leagueDb.ts";
import { parseJSON } from "../../../api/leagueFileUpload.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import local from "../../../util/local.ts";
import { getDefaultSettings } from "../../../views/newLeague.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending } from "./db.ts";
import { exportCollege } from "./portable.ts";
import { revealThrough } from "../runtime/reveal.ts";
import { buildWorld } from "../runtime/world.ts";
import { createStream } from "../../league/createStream/index.ts";
import remove from "../../league/remove.ts";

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
const PLAIN_LID = 2;
const SEASON = 2027;
const MIDSEASON = 5;
const PROGRAM_COUNT = 8;
const CREATE_TIMEOUT_MS = 30_000;
const KEPT_KEYS = new Set<LeagueDBStoreNames>(["players"]);

let restoreGlobals: () => void;

beforeAll(() => {
	restoreGlobals = saveGlobals(["indexedDB", ...IDB_GLOBALS]);
	for (const name of IDB_GLOBALS) {
		Reflect.set(globalThis, name, fakeIndexedDB[name]);
	}
	globalThis.indexedDB = new fakeIndexedDB.IDBFactory();
	idb.meta = new SafeIdb(connectMeta);
	idb.league = undefined as never;
	resetG();
	g.setWithoutSavingToDB("lid", undefined as never);
});

afterAll(async () => {
	await remove(SOURCE_LID);
	await remove(IMPORTED_LID);
	await remove(PLAIN_LID);
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	restoreGlobals();
});

const createLeague = (lid: number, leagueData: ReadableStream) =>
	createStream(leagueData, {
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
		name: `College ${lid}`,
		setLeagueCreationStatus: () => {},
		settings: getDefaultSettings(),
		shuffleRosters: false,
		startingSeasonFromInput: String(SEASON),
		teamsFromInput: helpers.addPopRank(helpers.getTeamsDefault()),
		tid: 0,
	});

const fileStream = (file: object) =>
	new Response(JSON.stringify(file))
		.body!.pipeThrough(new TextDecoderStream())
		.pipeThrough(parseJSON());

const collegeDump = async () => ({
	players: (await idb.league.getAll("players")).filter((p) => p.tid === -9),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

test(
	"a league made from a file with a college world gets that world, with its pids",
	async () => {
		await createLeague(
			SOURCE_LID,
			fileStream({ version: LEAGUE_DATABASE_VERSION }),
		);
		local.playerBioInfo = await loadNames();
		await buildWorld(SEASON, PROGRAMS.slice(0, PROGRAM_COUNT));
		await revealThrough(SEASON, MIDSEASON);
		await commitPending();
		const original = await collegeDump();
		const college = await exportCollege();
		assert.isDefined(college);
		assert.isAbove(original.players.length, 0);

		await createLeague(
			IMPORTED_LID,
			fileStream({ version: LEAGUE_DATABASE_VERSION, college }),
		);
		const imported = await collegeDump();
		assert.sameMembers(
			imported.players.map((p) => p.pid),
			original.players.map((p) => p.pid),
		);
		imported.stores.forEach((records, i) =>
			assert.lengthOf(records, original.stores[i]!.length),
		);
		const pro = (await idb.league.getAll("players")).filter(
			(p) => p.tid !== -9,
		);
		assert.isTrue(pro.every((p) => p.pid < COLLEGE_PID_BASE));
	},
	CREATE_TIMEOUT_MS,
);

test(
	"a league made from a file without a college world has none",
	async () => {
		await createLeague(
			PLAIN_LID,
			fileStream({ version: LEAGUE_DATABASE_VERSION }),
		);
		const plain = await collegeDump();
		assert.lengthOf(plain.players, 0);
		plain.stores.forEach((records) => assert.lengthOf(records, 0));
	},
	CREATE_TIMEOUT_MS,
);
