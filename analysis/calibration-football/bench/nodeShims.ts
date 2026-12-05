import "fake-indexeddb/auto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const DATA_DIR = fileURLToPath(new URL("../../../data/", import.meta.url));
const GEN_PREFIX = "/gen/";

// What src/test/setup.ts gives a test file, so the league engine loads outside Vitest
const globals: Record<string, unknown> = {
	__NODE_ENV: "test",
	__JSON_URLS: {
		names: `${GEN_PREFIX}names.json`,
		namesFemale: `${GEN_PREFIX}names-female.json`,
	},
	self: globalThis,
	window: globalThis,
	location: {},
	addEventListener: () => {},
	postMessage: () => {},
};
Object.assign(globalThis, globals);

// Loaded by name because the node project does not typecheck src
await import(new URL("../../../src/common/polyfills.ts", import.meta.url).href);

globalThis.fetch = async (url: Parameters<typeof fetch>[0]) => {
	if (typeof url !== "string") {
		throw new Error("Not supported");
	}
	return new Response(
		await readFile(url.replace(GEN_PREFIX, DATA_DIR), "utf8"),
	);
};
