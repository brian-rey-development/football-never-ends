import { assert, describe, test } from "vitest";
import { FULL, QUICK, parseArgs } from "./modes.ts";

describe("parseArgs", () => {
	test("is the quick mode of about 400 games unless --full is given", () => {
		assert.deepStrictEqual(parseArgs([]), { mode: QUICK, report: false });
		assert.strictEqual(QUICK.games, 400);
		assert.deepStrictEqual(parseArgs(["--full"]), {
			mode: FULL,
			report: false,
		});
		assert.strictEqual(FULL.games, 2000);
	});

	test("reads the report flag and a seed", () => {
		const options = parseArgs(["--report", "--seed=3"]);
		assert.isTrue(options.report);
		assert.strictEqual(options.mode.seed, 3);
		assert.strictEqual(options.mode.games, QUICK.games);
	});

	test("an argument it does not know is an error naming it", () => {
		assert.throws(() => parseArgs(["--fulll"]), /--fulll/);
	});
});
