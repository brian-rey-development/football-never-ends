import { assert, describe, test } from "vitest";
import { bestIndexes, type CompareRow } from "./model.ts";

const row = (
	cells: CompareRow["cells"],
	lowerIsBetter = false,
): CompareRow => ({
	key: "k",
	group: "g",
	label: "l",
	cells,
	lowerIsBetter,
});

describe("compare players model", () => {
	test("overlapping scouted ranges crown nobody", () => {
		const overlap = row([
			{ text: "40-50", value: 45, lo: 40, hi: 50 },
			{ text: "35-50", value: 42, lo: 35, hi: 50 },
		]);
		assert.strictEqual(bestIndexes(overlap).size, 0);
		const clear = row([
			{ text: "60-70", value: 65, lo: 60, hi: 70 },
			{ text: "15-25", value: 20, lo: 15, hi: 25 },
		]);
		assert.deepEqual([...bestIndexes(clear)], [0]);
	});

	test("equal values and lower-is-better stats", () => {
		assert.strictEqual(
			bestIndexes(
				row([
					{ text: "0", value: 0 },
					{ text: "0", value: 0 },
				]),
			).size,
			0,
		);
		assert.deepEqual(
			[
				...bestIndexes(
					row(
						[
							{ text: "3", value: 3 },
							{ text: "1", value: 1 },
						],
						true,
					),
				),
			],
			[1],
		);
	});
});
