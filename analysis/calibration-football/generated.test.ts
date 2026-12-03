import { assert, describe, test } from "vitest";
import { formatSource } from "./generated.ts";

describe("formatSource", () => {
	test("formats as the repository formatter does, so a regenerated file needs no format pass", async () => {
		const out = await formatSource(
			"x.ts",
			"export const A = [1,2,\n 3];\nif (A) {\nconst b = 1;\n}",
		);
		assert.strictEqual(
			out,
			"export const A = [1, 2, 3];\nif (A) {\n\tconst b = 1;\n}\n",
		);
	});

	test("a source it cannot parse is an error, not written as it is", async () => {
		let failure: unknown;
		try {
			await formatSource("x.ts", "export const = ;");
		} catch (error) {
			failure = error;
		}
		assert.instanceOf(failure, Error);
	});
});
