import { afterEach, assert, test, vi } from "vitest";
import { safely, serialized } from "./safely.ts";

afterEach(() => {
	vi.restoreAllMocks();
});

test("safely resolves when run rejects and logs once", async () => {
	const spy = vi.spyOn(console, "error").mockImplementation(() => {});
	await safely("label", () => Promise.reject(new Error("boom")));
	assert.strictEqual(spy.mock.calls.length, 1);
	assert.include(String(spy.mock.calls[0]![0]), "label");
});

test("safely resolves when run throws synchronously", async () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	await safely("label", () => {
		throw new Error("sync");
	});
});

test("safely does not log when run succeeds", async () => {
	const spy = vi.spyOn(console, "error").mockImplementation(() => {});
	await safely("label", () => Promise.resolve());
	assert.strictEqual(spy.mock.calls.length, 0);
});

test("serialized runs two jobs in order even when the first rejects", async () => {
	const order: string[] = [];
	const first = serialized(async () => {
		await new Promise((resolve) => setTimeout(resolve, 5));
		order.push("first");
		throw new Error("fail");
	});
	const second = serialized(() => {
		order.push("second");
		return Promise.resolve(2);
	});
	let message = "";
	try {
		await first;
	} catch (error) {
		message = (error as Error).message;
	}
	assert.strictEqual(message, "fail");
	assert.strictEqual(await second, 2);
	assert.deepEqual(order, ["first", "second"]);
});
