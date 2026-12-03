import { assert, test } from "vitest";
import { resetG } from "../../../test/helpers.ts";
import generate from "./generate.ts";

test("create player with no stats", () => {
	resetG();
	const p = generate(-2, 19, 2012, false);
	assert.strictEqual(p.stats.length, 0);
});
