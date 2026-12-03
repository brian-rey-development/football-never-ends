import { makeSeededRandom, resetQueues } from "@fne/kernel";
import { vi } from "vitest";

// Test files share a worker (isolate: false), so a spy, a fake timer, a replaced Math.random or a job a file left hanging on a module-level queue would reach the files after it. This resets what needs nothing from the app, so the package tests can use it without loading the worker.

const BASELINE_RANDOM = Symbol.for("fne.test.baselineRandom");

const holder = globalThis as typeof globalThis & {
	[BASELINE_RANDOM]?: () => number;
};

const baselineRandom = (holder[BASELINE_RANDOM] ??= Math.random);

// TEST_RANDOM_SEED=n gives every test file the same seeded Math.random stream in place of the real one, so a test whose result depends on unseeded draws fails under some seed and can be found by trying a few
const randomSeed = (): number | undefined => {
	const env = Reflect.get(Reflect.get(globalThis, "process") ?? {}, "env");
	const seed = Number(env?.TEST_RANDOM_SEED);
	return Number.isFinite(seed) && env?.TEST_RANDOM_SEED !== ""
		? seed
		: undefined;
};

const freshRandom = () => {
	const seed = randomSeed();
	return seed === undefined ? baselineRandom : makeSeededRandom(seed);
};

export const resetPureState = () => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	vi.useRealTimers();
	Math.random = freshRandom();
	resetQueues();
};
