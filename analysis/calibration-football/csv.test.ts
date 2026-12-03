import { assert, describe, test } from "vitest";
import { parseChunks, splitRecord } from "./csv.ts";

describe("splitRecord", () => {
	test("splits plain fields and keeps empty ones", () => {
		assert.deepEqual(splitRecord("a,,c,"), ["a", "", "c", ""]);
	});

	test("keeps commas inside quotes", () => {
		assert.deepEqual(splitRecord('a,"b,c",d'), ["a", "b,c", "d"]);
	});

	test("unescapes doubled quotes", () => {
		assert.deepEqual(splitRecord('"say ""hi""",x'), ['say "hi"', "x"]);
	});

	test("keeps NA as text for the caller to interpret", () => {
		assert.deepEqual(splitRecord("NA,1"), ["NA", "1"]);
	});

	test("a quoted field at the end of the line", () => {
		assert.deepEqual(splitRecord('a,"b"'), ["a", "b"]);
	});

	test("an unterminated quote is an error", () => {
		assert.throws(() => splitRecord('a,"b'), /unterminated/);
	});
});

describe("parseChunks", () => {
	test("handles a last record without a trailing newline", () => {
		assert.deepEqual(
			[...parseChunks(["a,b\nc,d"])],
			[
				["a", "b"],
				["c", "d"],
			],
		);
	});

	test("joins a record split across chunks", () => {
		assert.deepEqual(
			[...parseChunks(["a,b", "c\nd,e\n"])],
			[
				["a", "bc"],
				["d", "e"],
			],
		);
	});

	test("keeps a newline inside quotes in one record", () => {
		assert.deepEqual(
			[...parseChunks(['a,"x\ny"\nb,c\n'])],
			[
				["a", "x\ny"],
				["b", "c"],
			],
		);
	});

	test("strips carriage returns and skips blank lines", () => {
		assert.deepEqual(
			[...parseChunks(["a,b\r\n\r\nc,d\r\n"])],
			[
				["a", "b"],
				["c", "d"],
			],
		);
	});
});
