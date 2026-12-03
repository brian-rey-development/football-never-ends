import { describe, expect, test } from "vitest";
import { contractLedger } from "./contractLedger.ts";
import type { Contract } from "./types/contract.ts";

const contract = (over: Partial<Contract>): Contract => ({
	type: "freeAgent",
	start: 2024,
	amounts: [10, 10, 10, 10],
	payments: [],
	...over,
});

const kinds = (rows: ReturnType<typeof contractLedger>) =>
	rows.map((row) => `${row.season} ${row.tid} ${row.kind}`);

describe("contractLedger", () => {
	test("past seasons are paid, then guaranteed seasons, then the cuttable rest", () => {
		const rows = contractLedger(
			[
				contract({
					guaranteedThrough: 2025,
					payments: [{ season: 2024, tid: 3, amount: 10 }],
				}),
			],
			{ tid: 3, now: 2025 },
		);
		expect(kinds(rows)).toEqual([
			"2024 3 paid",
			"2025 3 guaranteed",
			"2026 3 open",
			"2027 3 open",
		]);
	});

	test("a contract without guaranteedThrough is guaranteed to its end", () => {
		const rows = contractLedger([contract({})], { tid: 3, now: 2024 });
		expect(rows.every((row) => row.kind === "guaranteed")).toBe(true);
	});

	test("after a release the old team owes only the guaranteed seasons, as dead money beside the new deal", () => {
		const rows = contractLedger(
			[
				contract({
					guaranteedThrough: 2026,
					payments: [{ season: 2024, tid: 3, amount: 10 }],
					endedEarly: { season: 2024, phase: 1, tid: 3 },
				}),
				contract({ start: 2025, amounts: [2], payments: [] }),
			],
			{ tid: 8, now: 2025 },
		);
		expect(kinds(rows)).toEqual([
			"2024 3 paid",
			"2025 3 dead",
			"2025 8 guaranteed",
			"2026 3 dead",
		]);
	});

	test("a retirement leaves nothing owed after it", () => {
		const rows = contractLedger(
			[
				contract({
					payments: [{ season: 2024, tid: 3, amount: 10 }],
					endedEarly: { season: 2024, phase: 1 },
				}),
			],
			{ tid: -3, now: 2025 },
		);
		expect(kinds(rows)).toEqual(["2024 3 paid"]);
	});
});
