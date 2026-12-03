import { describe, expect, test } from "vitest";
import { awaitChunk } from "./staleChunk.ts";

type ReloadEnv = NonNullable<Parameters<typeof awaitChunk>[1]>;
const RELOAD_WINDOW_MS = 60_000;

const CHROME_ERROR =
	"Failed to fetch dynamically imported module: https://example.com/gen/ui-chunk-abc.js";
const SAFARI_ERROR = "Importing a module script failed.";
const START = 1_000_000;
const PENDING = "pending";

const memoryStorage = (): ReloadEnv["storage"] => {
	const items = new Map<string, string>();
	return {
		getItem: (key) => items.get(key) ?? null,
		setItem: (key, value) => items.set(key, value),
	};
};

const makeEnv = (storage = memoryStorage()) => {
	let time = START;
	let reloads = 0;
	const env: ReloadEnv = {
		storage,
		now: () => time,
		reload: () => {
			reloads += 1;
		},
	};
	return {
		env,
		reloads: () => reloads,
		advance: (ms: number) => {
			time += ms;
		},
	};
};

// What an awaited load turns into after the pending microtasks have run: its value, its error, or PENDING if it never settles
const settle = <T>(promise: Promise<T>) => {
	const result = promise.then(
		(value) => ({ value }),
		(error: unknown) => ({ error }),
	);
	const timeout = new Promise<typeof PENDING>((resolve) => {
		setTimeout(() => resolve(PENDING), 0);
	});
	return Promise.race([result, timeout]);
};

const failing = (message: string) =>
	Promise.reject(new TypeError(message)) as Promise<unknown>;

describe("awaitChunk", () => {
	test("hands back a component that loaded", async () => {
		const { env, reloads } = makeEnv();
		expect(await awaitChunk(Promise.resolve("Component"), env)).toBe(
			"Component",
		);
		expect(reloads()).toBe(0);
	});

	test("reloads once for a missing chunk and never settles, so no error page shows", async () => {
		const { env, reloads } = makeEnv();
		expect(await settle(awaitChunk(failing(CHROME_ERROR), env))).toBe(PENDING);
		expect(await settle(awaitChunk(failing(SAFARI_ERROR), env))).toEqual({
			error: new TypeError(SAFARI_ERROR),
		});
		expect(reloads()).toBe(1);
	});

	test("may reload again once the window has passed", async () => {
		const { env, reloads, advance } = makeEnv();
		await settle(awaitChunk(failing(CHROME_ERROR), env));
		advance(RELOAD_WINDOW_MS);
		expect(await settle(awaitChunk(failing(CHROME_ERROR), env))).toBe(PENDING);
		expect(reloads()).toBe(2);
	});

	test("passes on any other error without reloading", async () => {
		const { env, reloads } = makeEnv();
		const error = new Error("Cannot read properties of undefined");
		expect(await settle(awaitChunk(Promise.reject(error), env))).toEqual({
			error,
		});
		expect(reloads()).toBe(0);
	});

	test("does not reload when the tab can't remember that it did", async () => {
		const broken = {
			getItem: () => {
				throw new Error("SecurityError");
			},
			setItem: () => {},
		};
		for (const storage of [undefined, broken]) {
			const { env, reloads } = makeEnv();
			env.storage = storage;
			expect(await settle(awaitChunk(failing(CHROME_ERROR), env))).toEqual({
				error: new TypeError(CHROME_ERROR),
			});
			expect(reloads()).toBe(0);
		}
	});
});
