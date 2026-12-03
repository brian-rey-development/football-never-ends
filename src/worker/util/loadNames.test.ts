import { assert, beforeEach, describe, test } from "vitest";
import { resetG } from "../../test/helpers.ts";
import { loadNames } from "./loadNames.ts";

const firstNames = (
	bio: Awaited<ReturnType<typeof loadNames>>,
	country: string,
) => bio.countries[country]!.first.map(([name]) => name);

describe("loadNames", () => {
	beforeEach(() => {
		resetG();
	});

	test("follows the league gender when no gender is given", async () => {
		assert.deepStrictEqual(firstNames(await loadNames(), "Argentina"), [
			"FirstName",
		]);
	});

	test("loads the requested gender whatever the league gender is", async () => {
		const female = await loadNames({ gender: "female" });
		assert.isAbove(firstNames(female, "Argentina").length, 1);
		assert.notInclude(firstNames(female, "Argentina"), "FirstName");

		const male = await loadNames({ gender: "male" });
		assert.deepStrictEqual(firstNames(male, "Argentina"), ["FirstName"]);
	});

	test("a call without a gender after a female load goes back to the league gender", async () => {
		await loadNames({ gender: "female" });
		assert.deepStrictEqual(firstNames(await loadNames(), "Argentina"), [
			"FirstName",
		]);
	});
});
