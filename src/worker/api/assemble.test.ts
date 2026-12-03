import { assert, test } from "vitest";
import { assembleDomains } from "./assemble.ts";

test("merges the handlers of every domain", () => {
	const merged = assembleDomains({ a: () => 1 }, { b: () => 2 });
	assert.deepEqual(Object.keys(merged), ["a", "b"]);
});

test("rejects a handler name defined in two domains", () => {
	// @ts-expect-error a appears in both domains
	const merged = assembleDomains({ a: () => 1 }, { b: () => 2, a: () => 3 });
	assert.deepEqual(Object.keys(merged).sort(), ["a", "b"]);
});
