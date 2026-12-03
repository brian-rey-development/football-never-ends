import "fake-indexeddb/auto";
import { assert, describe, test } from "vitest";
import { isFakeIndexedDbPatched, PATCH_MISSING } from "./fakeIndexedDbPatch.ts";

// patches/fake-indexeddb copies plain rows directly and leaves everything else to structuredClone, so a row must come back exactly like structuredClone would have stored it and stay separate from the object that was put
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
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});

const roundTrip = (db: IDBDatabase, row: { id: number }) => {
	const store = db.transaction("rows", "readwrite").objectStore("rows");
	store.put(row);
	return request(store.get(row.id));
};

describe("fake-indexeddb row cloning with the plain copy patch", () => {
	test("the patch is applied in this worktree", async () => {
		assert.isTrue(await isFakeIndexedDbPatched(), PATCH_MISSING);
	});

	test("a plain row reads back equal to what structuredClone gives, value by value", async () => {
		const db = await open("clone-plain");
		const row = {
			id: 1,
			group: 2,
			name: "Player",
			nested: { list: [1, "two", null, { deep: [true, false] }] },
			missing: undefined,
			notANumber: Number.NaN,
			infinite: Number.POSITIVE_INFINITY,
			negativeZero: -0,
			empty: {},
			emptyList: [],
		};
		const read = await roundTrip(db, row);
		assert.deepStrictEqual(read, structuredClone(row));
		assert.isTrue(Object.is(read.negativeZero, -0));
		assert.isTrue("missing" in read);
		db.close();
	});

	test("values a plain copy cannot represent still come back as structuredClone stores them", async () => {
		const db = await open("clone-special");
		const sparse: number[] = [];
		sparse[3] = 1;
		const shared = { n: 1 };
		const row = {
			id: 1,
			group: 1,
			date: new Date(86_400_000),
			map: new Map([["a", 1]]),
			set: new Set([1, 2]),
			bytes: new Uint8Array([1, 2, 3]),
			sparse,
			twice: [shared, shared],
			noPrototype: Object.assign(Object.create(null), { a: 1 }),
		};
		const read = await roundTrip(db, row);
		assert.deepStrictEqual(read, structuredClone(row));
		assert.instanceOf(read.date, Date);
		assert.instanceOf(read.map, Map);
		assert.isFalse(1 in read.sparse);
		db.close();
	});

	test("the stored row is separate from the object that was put and from every object read", async () => {
		const db = await open("clone-isolation");
		const row = { id: 1, group: 1, ratings: [{ ovr: 50 }] };
		const store = db.transaction("rows", "readwrite").objectStore("rows");
		store.put(row);
		row.ratings[0]!.ovr = 99;
		const first = await request(store.get(1));
		assert.strictEqual(first.ratings[0].ovr, 50);
		first.ratings[0].ovr = 1;
		const [fromGetAll] = await request(store.getAll());
		assert.strictEqual(fromGetAll.ratings[0].ovr, 50);
		const [fromIndex] = await request(store.index("group").getAll(1));
		assert.strictEqual(fromIndex.ratings[0].ovr, 50);
		assert.notStrictEqual(fromGetAll, fromIndex);
		db.close();
	});

	test("a cursor hands out its own copy of each row", async () => {
		const db = await open("clone-cursor");
		const store = db.transaction("rows", "readwrite").objectStore("rows");
		store.put({ id: 1, group: 1, ratings: [{ ovr: 50 }] });
		const cursor = await request(store.openCursor());
		cursor!.value.ratings[0].ovr = 1;
		const again = await request(store.get(1));
		assert.strictEqual(again.ratings[0].ovr, 50);
		db.close();
	});

	test("a row holding a function is refused, like before", async () => {
		const db = await open("clone-function");
		const store = db.transaction("rows", "readwrite").objectStore("rows");
		assert.throws(() => store.put({ id: 1, group: 1, run: () => 1 }));
		db.close();
	});

	test("a row that refers to itself is stored without overflowing the stack", async () => {
		const db = await open("clone-cycle");
		const row: { id: number; group: number; self?: unknown } = {
			id: 1,
			group: 1,
		};
		row.self = row;
		const read = await roundTrip(db, row);
		assert.strictEqual(read.self, read);
		db.close();
	});
});
