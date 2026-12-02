import { expect, test } from "vitest";
import { keys, last } from "./object.ts";

test("keys lists the own keys in insertion order", () => {
	expect(keys({ b: 1, a: 2 })).toEqual(["b", "a"]);
});

test("last returns the final item", () => {
	expect(last([1, 2, 3])).toBe(3);
});
