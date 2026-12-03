import { assert, test } from "vitest";
import { serializeScouting } from "./state.ts";

const SLOW_MS = 10;

test("a rejected task rejects its own caller and does not block later calls", async () => {
	const order: string[] = [];
	const failing = serializeScouting(() => {
		order.push("failing");
		return Promise.reject(new Error("boom"));
	});
	const later = serializeScouting(() => {
		order.push("later");
		return Promise.resolve("ok");
	});
	await failing.then(
		() => assert.fail("should have rejected"),
		(error: Error) => assert.strictEqual(error.message, "boom"),
	);
	assert.strictEqual(await later, "ok");
	assert.strictEqual(await serializeScouting(() => Promise.resolve(1)), 1);
	assert.deepStrictEqual(order, ["failing", "later"]);
});

test("tasks run one after another", async () => {
	const order: number[] = [];
	const slow = serializeScouting(async () => {
		await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
		order.push(1);
	});
	const fast = serializeScouting(() => {
		order.push(2);
		return Promise.resolve();
	});
	await Promise.all([slow, fast]);
	assert.deepStrictEqual(order, [1, 2]);
});
