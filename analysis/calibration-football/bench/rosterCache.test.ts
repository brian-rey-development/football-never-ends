import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, assert, beforeEach, describe, test } from "vitest";
import {
	cacheKey,
	fileExists,
	hashSources,
	prepareCache,
	rosterFile,
	writeAtomically,
} from "./rosterCache.ts";

let dir = "";

beforeEach(async () => {
	dir = await mkdtemp(path.join(tmpdir(), "fne-roster-cache-"));
});

afterEach(async () => {
	await rm(dir, { recursive: true, force: true });
});

const writeSource = async (name: string, text: string) => {
	await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
	await writeFile(path.join(dir, name), text);
};

describe("hashSources", () => {
	test("changes when a generator file changes, and only then", async () => {
		await writeSource("gen/a.ts", "export const a = 1;");
		const before = await hashSources(["gen"], dir);
		assert.strictEqual(await hashSources(["gen"], dir), before);
		await writeSource("gen/a.ts", "export const a = 2;");
		assert.notStrictEqual(await hashSources(["gen"], dir), before);
	});

	test("changes when a file is added, and ignores files that are not source", async () => {
		await writeSource("gen/a.ts", "export const a = 1;");
		const before = await hashSources(["gen"], dir);
		await writeSource("gen/notes.md", "not a source");
		assert.strictEqual(await hashSources(["gen"], dir), before);
		await writeSource("gen/b.ts", "export const b = 1;");
		assert.notStrictEqual(await hashSources(["gen"], dir), before);
	});
});

describe("cacheKey", () => {
	test("depends on both the sources and the seed", () => {
		assert.strictEqual(cacheKey("abc", 1), cacheKey("abc", 1));
		assert.notStrictEqual(cacheKey("abc", 1), cacheKey("abc", 2));
		assert.notStrictEqual(cacheKey("abc", 1), cacheKey("abd", 1));
	});
});

describe("the cache directory", () => {
	test("keeps the current key and removes the others", async () => {
		await prepareCache("old", dir);
		await prepareCache("new", dir);
		assert.deepStrictEqual(await readdir(dir), ["new"]);
	});

	test("a written roster file is found, and a missing one is not", async () => {
		await prepareCache("k", dir);
		const file = rosterFile("k", 0, dir);
		assert.isFalse(await fileExists(file));
		await writeAtomically(file, "[]");
		assert.isTrue(await fileExists(file));
		assert.deepStrictEqual(await readdir(path.join(dir, "k")), [
			"rosters-0.json",
		]);
	});
});
