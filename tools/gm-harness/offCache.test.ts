import {
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	rm,
	utimes,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, assert, beforeEach, describe, test } from "vitest";
import {
	hashSources,
	isKeyedPath,
	offCacheKey,
	restoreOffRun,
	storeOffRun,
} from "./offCache.ts";

const SLOT = { seed: 1, seasons: 10 };
const OFF_RUN = JSON.stringify({ seed: 1, mode: "off", teamSeasons: [] });

let root: string;

const put = async (path: string, content: string) => {
	await mkdir(dirname(join(root, path)), { recursive: true });
	await writeFile(join(root, path), content);
};

const keyOf = async (slot = SLOT) => offCacheKey(await hashSources(root), slot);

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "gm-cache-"));
	await put(
		"src/worker/core/executive/kernel/traits.ts",
		"export const K = 1;",
	);
	await put("src/worker/core/executive/kernel/traits.test.ts", "test");
	await put("src/worker/core/game/play.ts", "export const A = 1;");
	await put("src/worker/core/game/play.test.ts", "test");
	await put("src/test/harness/leagueRun.ts", "export const B = 1;");
	await put("src/test/harness/leagueRun.test.ts", "entry 1");
	await put("package.json", "{}");
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe("isKeyedPath", () => {
	test("leaves out the executive code and ordinary tests only", () => {
		assert.isFalse(isKeyedPath("src/worker/core/executive/kernel/traits.ts"));
		assert.isFalse(
			isKeyedPath("src/worker/core/executive/gm/evidence/load.ts"),
		);
		assert.isFalse(isKeyedPath("src/worker/core/draft/runPicks.test.ts"));
		assert.isTrue(isKeyedPath("src/worker/core/draft/runPicks.ts"));
		assert.isTrue(isKeyedPath("src/test/harness/leagueRun.test.ts"));
		assert.isTrue(isKeyedPath("src/worker/core/executiveBoard.ts"));
	});
});

describe("the off run key", () => {
	test("is the same when only an executive constant changes", async () => {
		const before = await keyOf();
		await put(
			"src/worker/core/executive/kernel/traits.ts",
			"export const K = 2;",
		);
		await put("src/worker/core/executive/newFile.ts", "export const N = 1;");
		await put("src/worker/core/game/play.test.ts", "a different test");
		assert.strictEqual(await keyOf(), before);
	});

	test("changes with any engine file", async () => {
		const before = await keyOf();
		await put("src/worker/core/game/play.ts", "export const A = 2;");
		const after = await keyOf();
		assert.notStrictEqual(after, before);
	});

	test("changes with a new engine file, a harness file or the league entry", async () => {
		const seen = new Set([await keyOf()]);
		await put("src/worker/core/game/extra.ts", "export const E = 1;");
		seen.add(await keyOf());
		await put("src/test/harness/leagueRun.ts", "export const B = 2;");
		seen.add(await keyOf());
		await put("src/test/harness/leagueRun.test.ts", "entry 2");
		seen.add(await keyOf());
		await put("package.json", '{"a":1}');
		seen.add(await keyOf());
		assert.strictEqual(seen.size, 5);
	});

	test("changes with the seed and the number of seasons", async () => {
		const keys = await Promise.all([
			keyOf(),
			keyOf({ seed: 2, seasons: 10 }),
			keyOf({ seed: 1, seasons: 4 }),
		]);
		assert.strictEqual(new Set(keys).size, 3);
	});
});

describe("the off run cache", () => {
	let dir: string;
	let source: string;

	beforeEach(async () => {
		dir = join(root, "cache");
		source = join(root, "off-1.json");
		await writeFile(source, OFF_RUN);
	});

	test("misses before a store and returns the same bytes after it", async () => {
		const target = join(root, "results", "off-1.json");
		assert.isFalse(await restoreOffRun(dir, SLOT, "abc", target));
		await storeOffRun(dir, SLOT, "abc", source);
		assert.isTrue(await restoreOffRun(dir, SLOT, "abc", target));
		assert.strictEqual(await readFile(target, "utf8"), OFF_RUN);
	});

	test("misses for another key, seed or number of seasons", async () => {
		await storeOffRun(dir, SLOT, "abc", source);
		const target = join(root, "out.json");
		assert.isFalse(await restoreOffRun(dir, SLOT, "other", target));
		assert.isFalse(
			await restoreOffRun(dir, { seed: 2, seasons: 10 }, "abc", target),
		);
		assert.isFalse(
			await restoreOffRun(dir, { seed: 1, seasons: 4 }, "abc", target),
		);
	});

	test("does not trust a file that is not a run of this seed in mode off", async () => {
		await storeOffRun(dir, SLOT, "abc", source);
		const [name] = await readdir(dir);
		await writeFile(join(dir, name!), "{not json");
		assert.isFalse(
			await restoreOffRun(dir, SLOT, "abc", join(root, "out.json")),
		);
		await writeFile(
			join(dir, name!),
			JSON.stringify({ seed: 1, mode: "drawn" }),
		);
		assert.isFalse(
			await restoreOffRun(dir, SLOT, "abc", join(root, "out.json")),
		);
	});

	test("keeps only the newest versions of a slot", async () => {
		for (let i = 0; i < 6; i++) {
			await storeOffRun(dir, SLOT, `key${i}`, source);
			const old = new Date(Date.now() - (6 - i) * 60_000);
			await utimes(join(dir, `off-s1-n10-key${i}.json`), old, old);
		}
		const names = (await readdir(dir)).sort();
		assert.deepStrictEqual(names, [
			"off-s1-n10-key2.json",
			"off-s1-n10-key3.json",
			"off-s1-n10-key4.json",
			"off-s1-n10-key5.json",
		]);
	});
});
