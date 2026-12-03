import { assert, describe, test } from "vitest";
import {
	capSpace,
	summaryItems,
	type CapRules,
	type FinanceTeam,
} from "./model.ts";

const rules: CapRules = {
	salaryCap: 200_000,
	salaryCapType: "soft",
	minPayroll: 150_000,
	luxuryPayroll: 250_000,
	luxuryTax: 1.5,
};

const team = (tid: number, payroll: number) =>
	({
		tid,
		seasonAttrs: { payrollOrSalaryPaid: payroll },
	}) as unknown as FinanceTeam;

describe("league finances model", () => {
	test("cap space compares millions of payroll with a cap in thousands", () => {
		assert.strictEqual(capSpace(team(0, 180), rules), 20);
		assert.strictEqual(capSpace(team(0, 210), rules), -10);
	});

	test("the summary names the user's room and drops the tax under a hard cap", () => {
		const items = summaryItems([team(0, 210)], 0, rules);
		assert.match(String(items.at(-1)!.note), /over the cap/);
		const hard = summaryItems([], 0, { ...rules, salaryCapType: "hard" });
		assert.strictEqual(
			hard.find((i) => i.label === "Luxury tax")!.value,
			"None",
		);
		assert.strictEqual(hard.length, 3);
	});
});
