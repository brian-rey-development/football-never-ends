import { assert, describe, test } from "vitest";
import {
	isFormer,
	spanText,
	wonAwards,
	type RecordRow,
	type RecordsView,
} from "./model.ts";

describe("team records model", () => {
	test("old names and folded teams count as former rows", () => {
		assert.isTrue(isFormer({ root: false } as RecordRow));
		assert.isTrue(isFormer({ root: true, disabled: true } as RecordRow));
		assert.isFalse(isFormer({ root: true } as RecordRow));
	});

	test("a one-season span is a single year", () => {
		assert.strictEqual(
			spanText({ start: 2026, end: 2026 } as RecordRow),
			"2026",
		);
		assert.strictEqual(
			spanText({ start: 2026, end: 2030 } as RecordRow),
			"2026–2030",
		);
	});

	test("only awards somebody has won get a column", () => {
		const view = {
			awardTypes: [
				{ shortName: "MVP", name: "MVP" },
				{ shortName: "DPOY", name: "DPOY" },
			],
			teams: [{ custom: { MVP: 1, DPOY: 0 } }],
		} as unknown as RecordsView;
		assert.deepEqual(
			wonAwards(view).map((a) => a.shortName),
			["MVP"],
		);
	});
});
