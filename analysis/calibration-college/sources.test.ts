import { mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { assert, describe, test } from "vitest";
import { cachePath, ensureCached, readRows } from "./sources.ts";

const CSV = "season,college,age\n2020,Alabama,21\n2021,Boston Col.,NA\n";

const tempCache = async () =>
	pathToFileURL(`${await mkdtemp(join(tmpdir(), "college-sources-"))}/`);

const stubFetch = (body: string, status = 200) => {
	const calls: string[] = [];
	const fetcher = async (url: string | URL | Request) => {
		calls.push(String(url));
		return new Response(body, { status });
	};
	return { calls, fetcher: fetcher as typeof fetch };
};

const collect = async (cacheDir: URL) => {
	const rows: { college: string; age: number | undefined }[] = [];
	for await (const r of readRows("combine", ["college", "age"], cacheDir)) {
		rows.push({ college: r.text("college"), age: r.number("age") });
	}
	return rows;
};

describe("ensureCached", () => {
	test("stores a download that readRows reads back", async () => {
		const cacheDir = await tempCache();
		const { fetcher } = stubFetch(CSV);
		await ensureCached("combine", fetcher, cacheDir);
		assert.deepEqual(await collect(cacheDir), [
			{ college: "Alabama", age: 21 },
			{ college: "Boston Col.", age: undefined },
		]);
	});

	test("does not download a file that is already cached", async () => {
		const cacheDir = await tempCache();
		const { calls, fetcher } = stubFetch(CSV);
		await ensureCached("combine", fetcher, cacheDir);
		await ensureCached("combine", fetcher, cacheDir);
		assert.strictEqual(calls.length, 1);
	});

	test("ignores a leftover partial file and downloads again", async () => {
		const cacheDir = await tempCache();
		const target = cachePath("combine", cacheDir);
		await writeFile(new URL(`${target.href}.partial`), "truncated");
		const { calls, fetcher } = stubFetch(CSV);
		await ensureCached("combine", fetcher, cacheDir);
		assert.strictEqual(calls.length, 1);
		assert.deepEqual(await readdir(cacheDir), ["combine.csv.gz"]);
	});

	test("a failed response names the URL", async () => {
		const cacheDir = await tempCache();
		const { fetcher } = stubFetch("", 404);
		try {
			await ensureCached("combine", fetcher, cacheDir);
			assert.fail("expected a rejection");
		} catch (error) {
			assert.match(String(error), /combine\.csv: HTTP 404/);
		}
	});
});

describe("readRows", () => {
	test("a missing column stops the read and names it", async () => {
		const cacheDir = await tempCache();
		const { fetcher } = stubFetch(CSV);
		await ensureCached("combine", fetcher, cacheDir);
		try {
			for await (const _ of readRows("combine", ["forty"], cacheDir)) {
				assert.fail("expected no rows");
			}
			assert.fail("expected a rejection");
		} catch (error) {
			assert.match(String(error), /forty/);
		}
	});
});
