import { afterEach, assert, test, vi } from "vitest";
import { executiveHooks, runHook } from "./index.ts";

afterEach(() => {
	vi.restoreAllMocks();
});

test("runHook passes its arguments to the hook", async () => {
	const hook = vi
		.spyOn(executiveHooks, "onTradeUndone")
		.mockResolvedValue(undefined);
	await runHook("onTradeUndone", 7);
	assert.deepEqual(hook.mock.calls, [[7]]);
});

test("runHook resolves and logs under the hook's label when the hook fails", async () => {
	const error = vi.spyOn(console, "error").mockImplementation(() => {});
	vi.spyOn(executiveHooks, "onSeasonEnd").mockRejectedValue(new Error("boom"));
	await runHook("onSeasonEnd");
	assert.strictEqual(error.mock.calls.length, 1);
	assert.include(String(error.mock.calls[0]![0]), "season end quote");
});

test("runHook lets a failed season review reach the phase change", async () => {
	vi.spyOn(executiveHooks, "onSeasonReview").mockRejectedValue(
		new Error("half applied"),
	);
	let thrown: unknown;
	await runHook("onSeasonReview").catch((error: unknown) => {
		thrown = error;
	});
	assert.instanceOf(thrown, Error);
	assert.strictEqual((thrown as Error).message, "half applied");
});
