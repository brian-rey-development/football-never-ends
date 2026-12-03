import { describe, expect, test } from "vitest";
import { groupOf, salaryChart } from "./salaryChart.ts";

describe("salary chart", () => {
	test("groups positions and sends released players to dead money", () => {
		expect(groupOf("QB", false)).toBe("qb");
		expect(groupOf("OL", false)).toBe("ol");
		expect(groupOf("CB", false)).toBe("defense");
		expect(groupOf("WR", false)).toBe("other");
		expect(groupOf("QB", true)).toBe("dead");
	});

	test("sums each season, and drops empty seasons and unused groups", () => {
		const contracts = [
			{ pos: "QB", released: false, amounts: [30, 30, 0] },
			{ pos: "WR", released: false, amounts: [10, 0, 0] },
			{ pos: "DL", released: true, amounts: [5, 0, 0] },
		];
		const { columns, series } = salaryChart(contracts, [2027, 2028, 2029]);
		expect(columns.map((c) => c.key)).toEqual(["2027", "2028"]);
		expect(series.map((s) => s.key)).toEqual(["qb", "other", "dead"]);
		const first = columns[0]!.segments;
		expect(first.find((s) => s.key === "qb")?.value).toBe(30);
		expect(first.find((s) => s.key === "dead")?.value).toBe(5);
	});
});
