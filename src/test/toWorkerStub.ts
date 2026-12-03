// Test files share a worker, and a file that makes the export stream first leaves it holding that file's toWorker, so every file that mocks toWorker uses this one and answers every call that any of them makes
export const toWorker = async (_type: string, name: string) => {
	if (name === "exportCollege") {
		const { exportCollege } =
			await import("../worker/core/college/io/portable.ts");
		return exportCollege();
	}
	if (name === "idbCacheFlush") {
		const { idb } = await import("../worker/db/idb.ts");
		if (idb.cache._status === "full") {
			await idb.cache.flush();
		}
	}
};
