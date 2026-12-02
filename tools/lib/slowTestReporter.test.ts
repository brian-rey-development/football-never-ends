import { describe, expect, test } from "vitest";
import { slowFileMessage, slowFiles } from "./slowTestReporter.ts";

const LIMIT = 10_000;

describe("slow test files", () => {
	test("only files over the limit are reported, slowest first", () => {
		const times = [
			{ file: "a.test.ts", ms: 9999 },
			{ file: "b.test.ts", ms: 12_000 },
			{ file: "c.test.ts", ms: 20_000 },
			{ file: "d.test.ts", ms: LIMIT },
		];
		expect(slowFiles(times, LIMIT).map(({ file }) => file)).toEqual([
			"c.test.ts",
			"b.test.ts",
		]);
	});

	test("the message names the file and the sim name to move it to", () => {
		const message = slowFileMessage(
			{ file: "src/worker/core/x.test.ts", ms: 12_345 },
			LIMIT,
		);
		expect(message).toContain("src/worker/core/x.test.ts took 12.3 s");
		expect(message).toContain("src/worker/core/x.sim.test.ts");
	});
});
