import { makeSeededRandom } from "@fne/kernel";
import "fake-indexeddb/auto";
import { assert, describe, test } from "vitest";
import { isFakeIndexedDbPatched, PATCH_MISSING } from "./fakeIndexedDbPatch.ts";

// patches/fake-indexeddb changes how a cursor finds its next record, so every cursor walk is checked here against a plain read of all rows
type Row = { id: number; group: number; pair: [number, number] };
type Direction = "next" | "nextunique" | "prev" | "prevunique";

const NUM_ROWS = 400;
const NUM_GROUPS = 7;
const NUM_REWRITES = 600;
const DIRECTIONS: readonly Direction[] = [
	"next",
	"nextunique",
	"prev",
	"prevunique",
];
// Four times the rows cost four times the work when a walk is linear and sixteen times when it is quadratic. A ratio of two walks holds on a loaded machine, where a fixed time budget does not.
const SMALL_STORE_ROWS = 4000;
const LARGE_STORE_ROWS = 16_000;
const MAX_GROWTH = 9;
const TIMED_WALKS = 3;

const request = <T>(req: IDBRequest<T>) =>
	new Promise<T>((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});

const open = (name: string) =>
	new Promise<IDBDatabase>((resolve, reject) => {
		const req = indexedDB.open(name, 1);
		req.onupgradeneeded = () => {
			const store = req.result.createObjectStore("rows", { keyPath: "id" });
			store.createIndex("group", "group");
			store.createIndex("pair", "pair");
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});

const makeRows = (count: number, random: () => number): Row[] =>
	Array.from({ length: count }, (_, id) => {
		const group = Math.floor(random() * NUM_GROUPS);
		return { id, group, pair: [group, Math.floor(random() * 3)] };
	});

// Rewriting rows leaves deleted markers in the index trees, which is the state a league is in after a few seasons
const fill = async (db: IDBDatabase, rows: readonly Row[], seed: number) => {
	const random = makeSeededRandom(seed);
	const store = db.transaction("rows", "readwrite").objectStore("rows");
	for (const row of rows) {
		store.put(row);
	}
	for (let i = 0; i < NUM_REWRITES && rows.length > 0; i++) {
		store.put(rows[Math.floor(random() * rows.length)]!);
	}
	await request(store.count());
};

type Source = IDBObjectStore | IDBIndex;

const walk = (
	source: Source,
	range: IDBKeyRange | undefined,
	direction: Direction,
	step?: (cursor: IDBCursorWithValue) => void,
) =>
	new Promise<number[]>((resolve, reject) => {
		const ids: number[] = [];
		const req = source.openCursor(range, direction);
		req.onerror = () => reject(req.error);
		req.onsuccess = () => {
			const cursor = req.result;
			if (!cursor) {
				resolve(ids);
				return;
			}
			ids.push((cursor.value as Row).id);
			if (step) {
				step(cursor);
			} else {
				cursor.continue();
			}
		};
	});

const keyOf = (source: Source, row: Row): number | number[] =>
	"objectStore" in source ? row[source.name as "group" | "pair"] : row.id;

// What the specification says a cursor returns, worked out from all rows with no cursor involved
const expected = (
	source: Source,
	rows: readonly Row[],
	range: IDBKeyRange | undefined,
	direction: Direction,
) => {
	const inRange = rows.filter(
		(row) => !range || range.includes(keyOf(source, row)),
	);
	const ascending = inRange.toSorted(
		(a, b) => indexedDB.cmp(keyOf(source, a), keyOf(source, b)) || a.id - b.id,
	);
	const unique = ascending.filter(
		(row, i) =>
			i === 0 ||
			indexedDB.cmp(keyOf(source, row), keyOf(source, ascending[i - 1]!)) !== 0,
	);
	if (direction === "next") {
		return ascending.map((row) => row.id);
	}
	if (direction === "nextunique") {
		return unique.map((row) => row.id);
	}
	if (direction === "prevunique") {
		return unique.toReversed().map((row) => row.id);
	}
	return ascending.toReversed().map((row) => row.id);
};

const rangesFor = (sourceName: string): (IDBKeyRange | undefined)[] => {
	if (sourceName === "rows") {
		return [
			undefined,
			IDBKeyRange.bound(50, 300),
			IDBKeyRange.bound(50, 300, true, true),
			IDBKeyRange.lowerBound(399),
			IDBKeyRange.upperBound(-1),
		];
	}
	if (sourceName === "group") {
		return [
			undefined,
			IDBKeyRange.only(3),
			IDBKeyRange.bound(2, 5),
			IDBKeyRange.bound(2, 5, true, true),
			IDBKeyRange.lowerBound(NUM_GROUPS),
		];
	}
	return [
		undefined,
		IDBKeyRange.bound([2], [""]),
		IDBKeyRange.bound([2, 1], [4, 1]),
		IDBKeyRange.only([3, 2]),
	];
};

const sourceOf = (db: IDBDatabase, name: string): Source => {
	const store = db.transaction("rows").objectStore("rows");
	return name === "rows" ? store : store.index(name);
};

const bestWalkMs = async (name: string, count: number) => {
	const db = await open(name);
	const store = db.transaction("rows", "readwrite").objectStore("rows");
	for (let id = 0; id < count; id++) {
		store.put({ id, group: 1, pair: [1, 0] });
	}
	await request(store.count());
	const times: number[] = [];
	for (let i = 0; i < TIMED_WALKS; i++) {
		const start = performance.now();
		const walked = await walk(
			sourceOf(db, "pair"),
			IDBKeyRange.bound([0], [""]),
			"next",
		);
		times.push(performance.now() - start);
		assert.strictEqual(walked.length, count);
	}
	db.close();
	return Math.min(...times);
};

describe("fake-indexeddb cursors with the position seek patch", () => {
	test("every source, range and direction returns the rows a full read gives", async () => {
		const rows = makeRows(NUM_ROWS, makeSeededRandom(1));
		const db = await open("cursor-walks");
		await fill(db, rows, 2);
		for (const name of ["rows", "group", "pair"]) {
			for (const range of rangesFor(name)) {
				for (const direction of DIRECTIONS) {
					const source = sourceOf(db, name);
					assert.deepStrictEqual(
						await walk(source, range, direction),
						expected(source, rows, range, direction),
						`${name} ${direction} ${JSON.stringify(range)}`,
					);
				}
			}
		}
		db.close();
	});

	test("continue with a key jumps forward and stops past the end of the range", async () => {
		const rows = makeRows(NUM_ROWS, makeSeededRandom(3));
		const db = await open("cursor-jumps");
		await fill(db, rows, 4);
		const range = IDBKeyRange.bound(1, 4);
		const jumped = await walk(sourceOf(db, "group"), range, "next", (cursor) =>
			cursor.continue((cursor.key as number) + 1),
		);
		const firstOfGroup = (group: number) =>
			rows.filter((row) => row.group === group).map((row) => row.id)[0];
		assert.deepStrictEqual(jumped, [1, 2, 3, 4].map(firstOfGroup));

		const pastTheEnd = await walk(
			sourceOf(db, "group"),
			range,
			"next",
			(cursor) => cursor.continue(NUM_GROUPS + 1),
		);
		assert.deepStrictEqual(pastTheEnd, [firstOfGroup(1)]);
		db.close();
	});

	test("continuePrimaryKey skips inside one key", async () => {
		const rows = makeRows(NUM_ROWS, makeSeededRandom(5));
		const db = await open("cursor-primary");
		await fill(db, rows, 6);
		const inGroup = rows.filter((row) => row.group === 2).map((row) => row.id);
		const target = inGroup[Math.floor(inGroup.length / 2)]!;
		let jumps = 0;
		const walked = await walk(
			sourceOf(db, "group"),
			IDBKeyRange.only(2),
			"next",
			(cursor) => {
				if (jumps === 0) {
					jumps += 1;
					cursor.continuePrimaryKey(2, target);
				} else {
					cursor.continue();
				}
			},
		);
		assert.deepStrictEqual(walked, [
			inGroup[0],
			...inGroup.filter((id) => id >= target),
		]);
		db.close();
	});

	test("rows deleted or added while the cursor is open are handled like a full read after the change", async () => {
		const rows = makeRows(NUM_ROWS, makeSeededRandom(7));
		const db = await open("cursor-changes");
		await fill(db, rows, 8);
		const store = db.transaction("rows", "readwrite").objectStore("rows");
		const inGroup = rows.filter((row) => row.group === 4).map((row) => row.id);
		const removed = inGroup[3]!;
		const added: Row = { id: NUM_ROWS + 1, group: 4, pair: [4, 0] };
		const walked = await walk(
			store.index("group"),
			IDBKeyRange.only(4),
			"next",
			(cursor) => {
				if ((cursor.value as Row).id === inGroup[1]) {
					store.delete(removed);
					store.put(added);
				}
				cursor.continue();
			},
		);
		assert.deepStrictEqual(walked, [
			...inGroup.filter((id) => id !== removed),
			added.id,
		]);
		db.close();
	});

	test("a ranged index walk over one large key grows with the rows and not with their square", async () => {
		// Unpatched, the large walk alone takes most of a minute
		assert.isTrue(await isFakeIndexedDbPatched(), PATCH_MISSING);
		const small = await bestWalkMs("cursor-small", SMALL_STORE_ROWS);
		const large = await bestWalkMs("cursor-large", LARGE_STORE_ROWS);
		assert.isBelow(large / small, MAX_GROWTH);
	});
});
