import { assert, describe, test } from "vitest";
import { statGroups } from "./model.ts";

describe("player game log model", () => {
	test("super columns split the stats into families", () => {
		const groups = statGroups(
			["pssYds", "pssTD", "rus"],
			[
				{ title: "", colspan: 7 },
				{ title: "Passing", colspan: 2 },
				{ title: "Rushing", colspan: 1 },
			],
		);
		assert.deepEqual(groups, [
			{ name: "Passing", stats: ["pssYds", "pssTD"] },
			{ name: "Rushing", stats: ["rus"] },
		]);
	});

	test("a single family needs no super columns", () => {
		assert.deepEqual(statGroups(["rus"], undefined), [
			{ name: "Stats", stats: ["rus"] },
		]);
		assert.deepEqual(statGroups([], undefined), []);
	});
});
