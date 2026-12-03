import { afterEach, assert, describe, test } from "vitest";
import { readTraitMode } from "./simProfile.ts";

const KEY = "PROFILE_TRAITS";
const env = (
	globalThis as unknown as {
		process: { env: Record<string, string | undefined> };
	}
).process.env;
const original = env[KEY];

afterEach(() => {
	if (original === undefined) {
		delete env[KEY];
	} else {
		env[KEY] = original;
	}
});

describe("readTraitMode", () => {
	test("defaults to neutral", () => {
		delete env[KEY];
		assert.strictEqual(readTraitMode(), "neutral");
	});

	test("accepts each valid value", () => {
		for (const mode of ["neutral", "drawn", "off", "extreme"] as const) {
			env[KEY] = mode;
			assert.strictEqual(readTraitMode(), mode);
		}
	});

	test("throws on anything else and names the variable", () => {
		env[KEY] = "random";
		assert.throws(() => readTraitMode(), /PROFILE_TRAITS/);
	});
});
