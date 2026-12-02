import { assert, describe, test } from "vitest";
import { TUNING } from "./tuning.ts";

const numbersIn = (value: unknown): number[] => {
	if (typeof value === "number") {
		return [value];
	}
	if (typeof value === "object" && value !== null) {
		return Object.values(value).flatMap(numbersIn);
	}
	return [];
};

describe("TUNING", () => {
	test("every row names its target and how it was set", () => {
		for (const row of TUNING) {
			assert.isAbove(row.target.length, 10, row.name);
			assert.isAbove(row.how.length, 20, row.name);
		}
	});

	test("every value is made of finite numbers", () => {
		for (const row of TUNING) {
			const numbers = numbersIn(row.value);
			assert.isAbove(numbers.length, 0, row.name);
			assert.isTrue(numbers.every(Number.isFinite), row.name);
		}
	});

	test("row names are unique", () => {
		const names = TUNING.map((row) => row.name);
		assert.strictEqual(new Set(names).size, names.length);
	});
});
