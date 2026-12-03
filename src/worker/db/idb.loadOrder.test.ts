import { test, vi } from "vitest";

// Cache.ts and connectMeta.ts import idb.ts back through their flush and their logging, so either can be the first of the database modules to run, as Cache.ts is for beforeView
test("Cache.ts can be the first database module to load", async () => {
	vi.resetModules();
	await import("./Cache.ts");
});

test("connectMeta.ts can be the first database module to load", async () => {
	vi.resetModules();
	await import("./connectMeta.ts");
});
