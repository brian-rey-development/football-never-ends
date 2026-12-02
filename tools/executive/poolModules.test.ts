import { existsSync, readFileSync } from "node:fs";
import { assert, describe, test } from "vitest";
import { rowKey } from "./frameBatch.ts";
import { batchFiles, buildPoolModule, rowListing } from "./poolModules.ts";

const overridesPath = (batch: string) =>
	batch.replace(/\.json$/, ".overrides.json");

describe("committed batches", () => {
	test("re-importing every batch reproduces its pool module byte for byte", () => {
		const batches = batchFiles();
		assert.isNotEmpty(batches);
		for (const batch of batches) {
			const { target, text } = buildPoolModule(batch);
			assert.strictEqual(text, readFileSync(target, "utf8"), target);
		}
	});
});

describe("pool contract", () => {
	test("every batch meets the tone, lead, lean, bluntness and variety quotas of its pool", () => {
		for (const batch of batchFiles()) {
			assert.deepEqual(buildPoolModule(batch).contract, [], batch);
		}
	});
});

describe("premise corrections", () => {
	test("That's not what happened opens one pool only, so no two dodge pools share its 4-grams", () => {
		const pools = batchFiles().filter((batch) =>
			buildPoolModule(batch).text.includes("That's not what happened"),
		);
		assert.isAtMost(pools.length, 1, pools.join(", "));
	});
});

describe("rowListing", () => {
	test("lists each batch row's hash next to its text, so an override can be written by hand", () => {
		const [batch] = batchFiles();
		const rows: unknown[] = JSON.parse(readFileSync(batch!, "utf8"));
		const lines = rowListing(batch!);
		assert.lengthOf(lines, rows.length);
		rows.forEach((row, index) => {
			const text = (row as { text: string }).text;
			assert.strictEqual(lines[index], `${rowKey(row)}  ${text}`);
		});
	});

	test("every overrides key is the hash of a row in its batch", () => {
		const withOverrides = batchFiles().filter((batch) =>
			existsSync(overridesPath(batch)),
		);
		assert.isNotEmpty(withOverrides);
		for (const batch of withOverrides) {
			const overrides = JSON.parse(readFileSync(overridesPath(batch), "utf8"));
			const hashes = new Set(
				rowListing(batch).map((line) => line.split("  ")[0]),
			);
			for (const key of Object.keys(overrides)) {
				assert.isTrue(hashes.has(key), `${batch} ${key}`);
			}
		}
	});
});
