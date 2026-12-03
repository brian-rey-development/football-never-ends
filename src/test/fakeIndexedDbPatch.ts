import "fake-indexeddb/auto";

export const PATCH_MISSING =
	'fake-indexeddb is not patched in this worktree, run "pnpm install" to apply patches/fake-indexeddb';

const request = <T>(req: IDBRequest<T>) =>
	new Promise<T>((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});

const openProbe = () =>
	new Promise<IDBDatabase>((resolve, reject) => {
		const req = indexedDB.open("patch-probe", 1);
		req.onupgradeneeded = () => {
			req.result.createObjectStore("rows", { keyPath: "id" });
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});

// The one way the patched copy differs from structuredClone: an object referenced twice inside a row is stored as two copies instead of one shared object. League rows never share objects, and it tells a patched worktree from an unpatched one without timing anything.
export const isFakeIndexedDbPatched = async () => {
	const db = await openProbe();
	const shared = { n: 1 };
	const store = db.transaction("rows", "readwrite").objectStore("rows");
	store.put({ id: 1, twice: [shared, shared] });
	const read = await request(store.get(1));
	db.close();
	return read.twice[0] !== read.twice[1];
};
