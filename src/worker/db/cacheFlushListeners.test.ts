import { assert, beforeEach, test, vi } from "vitest";
import { resetCache } from "../../test/helpers.ts";
import local from "../util/local.ts";
import { idb } from "./idb.ts";

type Transaction = { done: Promise<void> };

const mockDatabase = (done: Promise<void> = Promise.resolve()) => {
	const puts: unknown[] = [];
	const transaction = (): Transaction & Record<string, unknown> => ({
		abort: () => {},
		done,
		objectStore: () => ({
			delete: () => {},
			put: (record: unknown) => {
				puts.push(record);
			},
		}),
	});
	idb.cache._db = { transaction } as never;
	return puts;
};

const countCalls = () => {
	const state = { calls: 0 };
	idb.cache.flushListeners.push(() => {
		state.calls += 1;
		return Promise.resolve();
	});
	return state;
};

beforeEach(async () => {
	await resetCache({}, { stubFlush: false });
	local.autoSave = true;
});

test("a listener runs once after a flush that wrote something", async () => {
	mockDatabase();
	const state = countCalls();
	await idb.cache.messages.put({ mid: 1 } as never);
	await idb.cache.flush();
	assert.strictEqual(state.calls, 1);
});

test("a listener runs after a flush that had nothing to write", async () => {
	mockDatabase();
	const state = countCalls();
	await idb.cache.flush();
	assert.strictEqual(state.calls, 1);
});

test("a listener does not run when the flush fails", async () => {
	mockDatabase(Promise.reject(new Error("Transaction failed")));
	const state = countCalls();
	await idb.cache.messages.put({ mid: 1 } as never);
	const error = await idb.cache.flush().then(
		() => undefined,
		(error_: Error) => error_,
	);
	assert.strictEqual(error?.message, "Transaction failed");
	assert.strictEqual(state.calls, 0);
});

test("a listener does not run while Auto Save is off", async () => {
	mockDatabase();
	const state = countCalls();
	local.autoSave = false;
	await idb.cache.messages.put({ mid: 1 } as never);
	await idb.cache.flush();
	assert.strictEqual(state.calls, 0);
});

test("the pro records of a flush are written before its listeners start", async () => {
	const puts = mockDatabase();
	const seen: number[] = [];
	idb.cache.flushListeners.push(() => {
		seen.push(puts.length);
		return Promise.resolve();
	});
	await idb.cache.messages.put({ mid: 1 } as never);
	await idb.cache.flush();
	assert.deepStrictEqual(seen, [1]);
});

test("listeners run in the order they were added, one after the other", async () => {
	mockDatabase();
	const order: string[] = [];
	idb.cache.flushListeners.push(
		async () => {
			await Promise.resolve();
			order.push("first");
		},
		() => {
			order.push("second");
			return Promise.resolve();
		},
	);
	await idb.cache.flush();
	assert.deepStrictEqual(order, ["first", "second"]);
});

test("a listener that fails does not fail the flush or stop the listeners after it", async () => {
	mockDatabase();
	const errors = vi.spyOn(console, "error").mockImplementation(() => {});
	const state = { later: 0 };
	idb.cache.flushListeners.push(
		() => Promise.reject(new Error("College save failed")),
		() => {
			state.later += 1;
			return Promise.resolve();
		},
	);
	await idb.cache.messages.put({ mid: 1 } as never);

	await idb.cache.flush();

	assert.strictEqual(state.later, 1);
	assert.strictEqual(errors.mock.calls.length, 1);
	errors.mockRestore();
});
