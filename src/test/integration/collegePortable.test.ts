import { afterAll, assert, beforeAll, beforeEach, test, vi } from "vitest";
import { LEAGUE_DATABASE_VERSION } from "../../common/constants.ts";
import type { CollegeWeek } from "@fne/college";
import { local } from "../../ui/util/local.ts";
import makeExportStream from "../../ui/util/makeExportStream.ts";
import { closeFakeLeague, openFakeLeague } from "../fakeLeague.ts";
import { COLLEGE_STORE_NAMES } from "../../common/storeDefs.ts";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import workerLocal from "../../worker/util/local.ts";
import { loadNames } from "../../worker/util/loadNames.ts";
import { PROGRAMS } from "../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	nextCollegePid,
	stageDelete,
} from "../../worker/core/college/io/db.ts";
import {
	COLLEGE_EXPORT_VERSION,
	decodeTypedArrays,
	encodeTypedArrays,
	exportCollege,
	importCollege,
	type CollegeExport,
} from "../../worker/core/college/io/portable.ts";
import {
	revealAll,
	revealNextWeek,
	revealThrough,
} from "../../worker/core/college/runtime/reveal.ts";
import { buildWorld } from "../../worker/core/college/runtime/world.ts";

vi.mock("../../ui/util/toWorker.ts", () => import("../toWorkerStub.ts"));

const LID = 7822;
const SEASON = 2027;
const LEAGUE_SEED = 912;
const SEEDS = PROGRAMS.slice(0, 8);
const MIDSEASON = 7;
const STAGED_WEEK = MIDSEASON + 1;

type Dump = Awaited<ReturnType<typeof dump>>;

let base: Dump;

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const clearAll = async () => {
	discardPending();
	const names = ["players", ...COLLEGE_STORE_NAMES] as const;
	await Promise.all(names.map((store) => idb.league.clear(store)));
};

const restore = async (snapshot: Dump) => {
	await clearAll();
	const names = ["players", ...COLLEGE_STORE_NAMES] as const;
	const tx = idb.league.transaction(names, "readwrite");
	snapshot.players.forEach((p) => void tx.objectStore("players").put(p));
	COLLEGE_STORE_NAMES.forEach((store, i) => {
		snapshot.stores[i]!.forEach(
			(record) => void tx.objectStore(store).put(record as never),
		);
	});
	await tx.done;
};

const isTypedArray = (value: unknown): value is Float64Array =>
	ArrayBuffer.isView(value);

// JSON has no negative zero and drops a key whose value is undefined, so a file cannot carry either
const asAFileHoldsIt = (value: unknown): unknown => {
	if (isTypedArray(value)) {
		return value.map((x) => (x === 0 ? 0 : x));
	}
	if (Array.isArray(value)) {
		return value.map(asAFileHoldsIt);
	}
	if (typeof value === "object" && value !== null) {
		return Object.fromEntries(
			Object.entries(value)
				.filter(([, v]) => v !== undefined)
				.map(([k, v]) => [k, asAFileHoldsIt(v)]),
		);
	}
	return Object.is(value, -0) ? 0 : value;
};

// What a file does to a value, which a deep clone does not
const throughJson = (value: unknown): unknown => {
	const text = JSON.stringify(value);
	return JSON.parse(text);
};

const throughFile = async (): Promise<CollegeExport> => {
	return throughJson(await exportCollege()) as CollegeExport;
};

const saved = async () => {
	await commitPending();
	return {
		weeks: await idb.league.getAll("collegeWeeks"),
		doc: await idb.league.get("collegeSeasons", SEASON),
	};
};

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

const refused = async (attempt: Promise<unknown>) => {
	const error = await attempt.then(
		() => undefined,
		(error_: unknown) => error_,
	);
	assert.instanceOf(error, Error);
};

const exportOptions = { compressed: true, includeCollege: true };

const midSeason = async () => {
	await restore(base);
	await revealThrough(SEASON, MIDSEASON);
	await commitPending();
};

beforeAll(async () => {
	await openFakeLeague(LID);
	local.setState({ lid: LID });
	workerLocal.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	base = await dump();
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(() => {
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
});

test("a world exported mid season and imported into an empty league is the same database", async () => {
	await midSeason();
	const original = await dump();
	const file = await throughFile();
	await clearAll();
	await importCollege(file);
	await commitPending();
	const imported = await dump();
	const expected = asAFileHoldsIt(original) as Dump;
	assert.deepStrictEqual(imported.players, expected.players);
	COLLEGE_STORE_NAMES.forEach((_, i) =>
		assert.deepStrictEqual(imported.stores[i], expected.stores[i]),
	);
});

test("an imported world goes on to the same season as the original", async () => {
	await midSeason();
	const file = await throughFile();
	await revealAll(SEASON);
	const continued = await saved();
	await clearAll();
	await importCollege(file);
	await commitPending();
	await revealAll(SEASON);
	assert.deepStrictEqual(await saved(), continued);
	assert.isDefined(continued.doc!.postseason!.champion);
});

test("an export taken while a week is staged includes that week", async () => {
	await midSeason();
	assert.strictEqual(await revealNextWeek(SEASON), STAGED_WEEK);
	const file = await throughFile();
	const weeks = decodeTypedArrays(file.weeks) as CollegeWeek[];
	assert.sameMembers(
		weeks.map((week) => week.week),
		Array.from({ length: STAGED_WEEK }, (_, i) => i + 1),
	);
	assert.lengthOf(await idb.league.getAll("collegeWeeks"), MIDSEASON);
	discardPending();
});

test("a league without a college world exports nothing", async () => {
	await clearAll();
	assert.isUndefined(await exportCollege());
});

test("a file with a version or a typed array tag that is not known is refused", async () => {
	await midSeason();
	const file = await throughFile();
	const week = file.weeks[0] as { home: { type: string } };
	await clearAll();
	await refused(
		importCollege({ ...file, version: COLLEGE_EXPORT_VERSION + 1 } as never),
	);
	week.home.type = "Int8Array";
	await refused(importCollege(file));
	assert.throws(() => decodeTypedArrays({ type: "Uint32Array", data: [1] }));
	discardPending();
});

const SAMPLES = [
	new Uint8Array([0, 1, 255]),
	new Int32Array([-5, 0, 2 ** 30 + 7]),
	new Float32Array([0.5, -2.25]),
	new Float64Array([1 / 3, Math.PI, 1e-300]),
	new Uint16Array([0, 65535]),
	new Uint8Array(0),
	new Int32Array(0),
	new Float32Array(0),
	new Float64Array(0),
	new Uint16Array(0),
];

test.each(SAMPLES.map((sample) => [sample.constructor.name, sample] as const))(
	"%s survives a trip through JSON as the same class with the same values",
	(_, sample) => {
		const back = decodeTypedArrays(
			throughJson(encodeTypedArrays({ nested: [sample] })),
		) as { nested: unknown[] };
		assert.strictEqual(
			(back.nested[0] as object).constructor,
			sample.constructor,
		);
		assert.deepStrictEqual(back.nested[0], sample);
	},
);

test("a Float64 value that a Float32 cannot hold keeps its exact value", () => {
	const back = decodeTypedArrays(
		throughJson(encodeTypedArrays(new Float64Array([1 / 3]))),
	) as Float64Array;
	assert.strictEqual(back[0], 1 / 3);
	assert.notStrictEqual(Math.fround(1 / 3), 1 / 3);
});

test("the league export carries the college world, and leaves the key out when there is none", async () => {
	await midSeason();
	const withWorld = JSON.parse(
		await readStream(await makeExportStream(["players"], exportOptions)),
	);
	assert.strictEqual(withWorld.version, LEAGUE_DATABASE_VERSION);
	assert.strictEqual(withWorld.college.version, COLLEGE_EXPORT_VERSION);
	assert.deepStrictEqual(withWorld.college, await throughFile());
	assert.isUndefined(
		(withWorld.players ?? []).find((p: { tid: number }) => p.tid < 0),
	);
	const playersOnly = JSON.parse(
		await readStream(await makeExportStream(["players"], { compressed: true })),
	);
	assert.notProperty(playersOnly, "college");
	await clearAll();
	const without = JSON.parse(
		await readStream(await makeExportStream(["players"], exportOptions)),
	);
	assert.notProperty(without, "college");
});

test("after an import no pid the exported world ever gave is given again", async () => {
	await midSeason();
	const newest = Math.max(...base.players.map((p) => p.pid));
	stageDelete([newest]);
	await commitPending();
	const file = await throughFile();
	const given = Math.max(...file.seasons.map((doc) => doc.nextPid as number));
	const living = Math.max(...file.players.map((p) => p.pid as number));
	assert.isAbove(given, living + 1);
	await clearAll();
	await importCollege(file);
	assert.isAtLeast(nextCollegePid(), given);
});
