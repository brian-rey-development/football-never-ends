import { assert, describe, test } from "vitest";
import {
	bestMine,
	hasSpread,
	leadersOf,
	pairPoints,
	qualified,
	type ChartRow,
} from "./model.ts";

const row = (
	id: number,
	values: Record<string, number>,
	mine = false,
): ChartRow => ({
	id,
	name: `P${id}`,
	href: "",
	mine,
	value: (stat) => values[stat],
});

describe("stat charts model", () => {
	const rows = [
		row(1, { att: 400, ypa: 6 }),
		row(2, { att: 50, ypa: 12 }),
		row(3, { att: 300, ypa: 8 }, true),
	];

	test("a rate needs a quarter of the busiest workload to qualify", () => {
		assert.deepEqual(
			qualified(rows, "att").map((r) => r.id),
			[1, 3],
		);
	});

	test("leaders follow the sort direction", () => {
		assert.deepEqual(
			leadersOf(rows, "ypa", "asc").map((l) => l.row.id),
			[1, 3, 2],
		);
	});

	test("the user's best row marks the distribution", () => {
		const values = rows.map((r) => ({ row: r, value: r.value("ypa")! }));
		assert.equal(bestMine(values, "desc")?.row.id, 3);
	});

	test("a row missing either measure is left off the scatter", () => {
		const points = pairPoints([...rows, row(4, { att: 10 })], {
			x: "att",
			y: "ypa",
		});
		assert.equal(points.length, 3);
	});

	test("a stat where every row is equal has no spread to chart", () => {
		assert.isTrue(hasSpread(rows, "ypa"));
		assert.isFalse(hasSpread([row(1, { pts: 0 }), row(2, { pts: 0 })], "pts"));
		assert.isFalse(hasSpread([row(1, { pts: 7 })], "pts"));
	});
});
