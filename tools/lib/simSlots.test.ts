import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, assert, beforeEach, describe, test } from "vitest";
import { acquireSimSlot, slotCount, withSimSlot } from "./simSlots.ts";

const GB = 1024 ** 3;
// Far above any pid the kernel hands out, so no process has it
const DEAD_PID = 2 ** 30;
const POLL_MS = 5;

let dir: string;

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "sim-slots-"));
});

afterEach(() => rm(dir, { recursive: true, force: true }));

describe("slotCount", () => {
	test("memory limits a 24 GB machine with 15 cores to 6 leagues", () => {
		assert.strictEqual(slotCount(15, 24 * GB, undefined), 6);
	});

	test("cores limit a machine with plenty of memory", () => {
		assert.strictEqual(slotCount(8, 128 * GB, undefined), 6);
	});

	test("a small machine still gets one slot", () => {
		assert.strictEqual(slotCount(2, 4 * GB, undefined), 1);
	});

	test("the environment overrides the count, and a bad value is ignored", () => {
		assert.strictEqual(slotCount(15, 24 * GB, "3"), 3);
		assert.strictEqual(slotCount(15, 24 * GB, "many"), 6);
		assert.strictEqual(slotCount(15, 24 * GB, "0"), 6);
	});
});

describe("acquireSimSlot", () => {
	test("hands out each slot once and frees it on release", async () => {
		const first = await acquireSimSlot({ dir, count: 2 });
		const second = await acquireSimSlot({ dir, count: 2 });
		assert.deepStrictEqual((await readdir(dir)).sort(), ["slot-0", "slot-1"]);
		first();
		assert.deepStrictEqual(await readdir(dir), ["slot-1"]);
		second();
		assert.deepStrictEqual(await readdir(dir), []);
	});

	test("waits while every slot is taken and continues when one is released", async () => {
		const release = await acquireSimSlot({ dir, count: 1 });
		let waiting = false;
		let acquired = false;
		const pending = acquireSimSlot({
			dir,
			count: 1,
			pollMs: POLL_MS,
			onWait: () => {
				waiting = true;
			},
		}).then((releaseSecond) => {
			acquired = true;
			return releaseSecond;
		});
		await new Promise((resolve) => setTimeout(resolve, 50));
		assert.isTrue(waiting);
		assert.isFalse(acquired);
		release();
		(await pending)();
		assert.isTrue(acquired);
	});

	test("takes over a slot whose holder is no longer running", async () => {
		await writeFile(join(dir, "slot-0"), String(DEAD_PID));
		const release = await acquireSimSlot({ dir, count: 1 });
		release();
		assert.deepStrictEqual(await readdir(dir), []);
	});
});

describe("withSimSlot", () => {
	test("never runs more jobs at once than there are slots, and frees the slot when a job throws", async () => {
		let active = 0;
		let peak = 0;
		const job = (fail: boolean) =>
			withSimSlot(
				async () => {
					active += 1;
					peak = Math.max(peak, active);
					await new Promise((resolve) => setTimeout(resolve, 20));
					active -= 1;
					if (fail) {
						throw new Error("league failed");
					}
				},
				{ dir, count: 2, pollMs: POLL_MS },
			).catch(() => {});
		await Promise.all([job(false), job(true), job(false), job(true)]);
		assert.strictEqual(peak, 2);
		assert.deepStrictEqual(await readdir(dir), []);
	});
});
