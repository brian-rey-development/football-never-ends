import { assert, describe, test } from "vitest";
import { plottedRows, type PlotAxis } from "./plotted.tsx";

const axis = (lowFirst: boolean): PlotAxis<string> => ({
	title: "Stat",
	format: String,
	lowFirst,
});

describe("plotted rows", () => {
	test("each axis ranks best first, with ties sharing a place", () => {
		const points = [
			{ x: 10, y: 3, row: "a" },
			{ x: 30, y: 1, row: "b" },
			{ x: 30, y: 2, row: "c" },
		];
		const rows = plottedRows(points, [axis(false), axis(true)]);
		assert.deepStrictEqual(
			rows.map((r) => [r.xRank, r.yRank]),
			[
				[3, 3],
				[1, 1],
				[1, 2],
			],
		);
	});
});
