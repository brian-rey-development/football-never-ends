import { assert, describe, test } from "vitest";
import { GOAL_CLASS_LABELS } from "./goalClasses.ts";
import {
	AIR_CLASS_LABELS,
	YAC_CLASS_LABELS,
	airYardsClass,
	yacClass,
} from "./passClasses.ts";
import { RUN_CLASS_LABELS, runClass } from "./runClasses.ts";
import { YARDAGE_FIT } from "../generated/yardageFit.ts";

const { pass, run, probs } = YARDAGE_FIT;

const isNonDecreasing = (values: readonly number[]) =>
	values.every((v, i) => i === 0 || v >= values[i - 1]!);

const tables = [
	...pass.airYards,
	...pass.yac,
	...pass.goalAirYards,
	...pass.goalPassYards,
	...run.components,
	...run.goal,
];

describe("YARDAGE_FIT", () => {
	test("every table has one quantile per probability and never decreases", () => {
		for (const table of tables) {
			assert.strictEqual(table.quantiles.length, probs.length, table.label);
			assert.isTrue(isNonDecreasing(table.quantiles), table.label);
			assert.isTrue(table.quantiles.every(Number.isFinite), table.label);
		}
	});

	test("the probability grid runs from 0 to 1 in order", () => {
		assert.strictEqual(probs[0], 0);
		assert.strictEqual(probs.at(-1), 1);
		assert.isTrue(probs.every((p, i) => i === 0 || p > probs[i - 1]!));
	});

	test("there is one table for every class label", () => {
		assert.strictEqual(pass.airYards.length, AIR_CLASS_LABELS.length);
		assert.strictEqual(pass.yac.length, YAC_CLASS_LABELS.length);
		assert.strictEqual(run.components.length, RUN_CLASS_LABELS.length);
		assert.strictEqual(pass.goalAirYards.length, GOAL_CLASS_LABELS.length);
		assert.strictEqual(pass.goalPassYards.length, GOAL_CLASS_LABELS.length);
		assert.strictEqual(
			pass.goalCompletionShift.length,
			GOAL_CLASS_LABELS.length,
		);
		assert.strictEqual(run.goal.length, GOAL_CLASS_LABELS.length);
	});

	test("table labels match the class definitions", () => {
		const labelsOf = (list: readonly { label: string }[]) =>
			list.map((t) => t.label);
		assert.deepEqual(labelsOf(pass.airYards), [...AIR_CLASS_LABELS]);
		assert.deepEqual(labelsOf(pass.yac), [...YAC_CLASS_LABELS]);
		assert.deepEqual(labelsOf(run.components), [...RUN_CLASS_LABELS]);
		assert.deepEqual(labelsOf(pass.goalAirYards), [...GOAL_CLASS_LABELS]);
		assert.deepEqual(labelsOf(run.goal), [...GOAL_CLASS_LABELS]);
	});

	test("run component shares sum to one", () => {
		const total = run.components.reduce((sum, c) => sum + c.share, 0);
		assert.closeTo(total, 1, 0.001);
	});

	test("each run component stays inside its class edges", () => {
		run.components.forEach((component, index) => {
			assert.isTrue(
				component.quantiles.every((yds) => runClass(Math.round(yds)) === index),
				component.label,
			);
		});
	});

	test("class functions pick the table a situation belongs to", () => {
		assert.strictEqual(airYardsClass(1, 10), 0);
		assert.strictEqual(
			AIR_CLASS_LABELS[airYardsClass(3, 1)],
			"3rd-4th and 1-2",
		);
		assert.strictEqual(
			AIR_CLASS_LABELS[airYardsClass(4, 20)],
			"3rd-4th and 13+",
		);
		assert.strictEqual(YAC_CLASS_LABELS[yacClass(-3)], "air yards < 0");
		assert.strictEqual(YAC_CLASS_LABELS[yacClass(20)], "air yards 20+");
	});

	test("goal-line catches cannot gain more than the line allows", () => {
		const reach = [1, 2, 5, 10, 20];
		pass.goalPassYards.forEach((table, index) => {
			assert.isAtMost(table.quantiles.at(-1)!, reach[index]!, table.label);
		});
	});

	test("completion and interception curves are well formed", () => {
		const { completionRate, interceptionRelative } = pass;
		assert.strictEqual(
			completionRate.knots.length,
			completionRate.rates.length,
		);
		assert.isTrue(completionRate.rates.every((r) => r > 0 && r < 1));
		assert.strictEqual(
			interceptionRelative.knots.length,
			interceptionRelative.multipliers.length,
		);
		assert.isTrue(isNonDecreasing(completionRate.knots));
		assert.isTrue(isNonDecreasing(interceptionRelative.knots));
	});
});
