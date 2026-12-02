import { assert, describe, test } from "vitest";
import { parseArgs } from "./args.ts";
import {
	describeViolation,
	findViolations,
	planUpdate,
	type Baseline,
	type Contributors,
} from "./ratchet.ts";

const baselineOf = (metrics: Record<string, number>): Baseline => ({
	metrics,
	slow: { fastTierSeconds: 200 },
	allowances: [],
	oversizedFiles: [],
});

const CONTRIBUTORS: Contributors = {
	"fnOver20.src/ui": [
		{ file: "src/ui/big.tsx", count: 900 },
		{ file: "src/ui/small.tsx", count: 10 },
	],
};

describe("findViolations", () => {
	test("passes when every metric is equal or lower", () => {
		const found = findViolations({ a: 5, b: 3 }, { a: 5, b: 2 }, {});
		assert.deepStrictEqual(found, []);
	});

	test("names the metric, both numbers and the top files when a metric grows", () => {
		const [violation] = findViolations(
			{ "fnOver20.src/ui": 100 },
			{ "fnOver20.src/ui": 120 },
			CONTRIBUTORS,
		);
		assert.strictEqual(violation?.baseline, 100);
		assert.strictEqual(violation?.value, 120);
		const message = describeViolation(violation!);
		assert.include(message, "fnOver20.src/ui grew from 100 to 120");
		assert.include(message, "src/ui/big.tsx (900)");
	});

	test("lines are recorded but never fail the gate", () => {
		const found = findViolations(
			{ "lines.src/ui": 100 },
			{ "lines.src/ui": 120 },
			{},
		);
		assert.deepStrictEqual(found, []);
	});

	test("a metric missing from the baseline fails and asks for an update", () => {
		const [violation] = findViolations({}, { fresh: 0 }, {});
		assert.include(describeViolation(violation!), "has no baseline");
	});
});

describe("planUpdate", () => {
	test("writes lowered numbers and new metrics without any reason", () => {
		const plan = planUpdate(
			baselineOf({ a: 5 }),
			{ a: 4, b: 9 },
			{},
			undefined,
		);
		assert.isTrue(plan.ok);
		assert.deepStrictEqual(plan.ok && plan.baseline.metrics, { a: 4, b: 9 });
		assert.deepStrictEqual(plan.ok && plan.baseline.slow, {
			fastTierSeconds: 200,
		});
	});

	test("refuses a raise without a reason and names the metric", () => {
		const plan = planUpdate(baselineOf({ a: 5 }), { a: 6 }, {}, undefined);
		assert.isFalse(plan.ok);
		assert.deepStrictEqual(!plan.ok && plan.increases.map((i) => i.metric), [
			"a",
		]);
	});

	test("a blank reason counts as no reason", () => {
		assert.isFalse(planUpdate(baselineOf({ a: 5 }), { a: 6 }, {}, "  ").ok);
	});

	test("accepts a raise with a reason and records it as an allowance", () => {
		const plan = planUpdate(baselineOf({ a: 5 }), { a: 6 }, {}, "new feature");
		assert.deepStrictEqual(plan.ok && plan.baseline.allowances, [
			{ metric: "a", from: 5, to: 6, reason: "new feature" },
		]);
	});
});

describe("parseArgs", () => {
	test("reads the reason after the flag or after an equals sign", () => {
		assert.strictEqual(
			parseArgs(["--update", "--allow-increase", "why"]).allowIncrease,
			"why",
		);
		assert.strictEqual(
			parseArgs(["--allow-increase=because"]).allowIncrease,
			"because",
		);
	});

	test("rejects the flag without a reason", () => {
		assert.throws(() => parseArgs(["--allow-increase"]), "needs a reason");
		assert.throws(
			() => parseArgs(["--allow-increase", "--update"]),
			"needs a reason",
		);
	});
});
