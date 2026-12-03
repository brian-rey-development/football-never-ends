import { assert, describe, test } from "vitest";
import { METRICS } from "./metrics.ts";
import { PLAYER_STATS } from "./players.ts";
import targetsJson from "./targets.json" with { type: "json" };
import { parseTargets } from "./targets.ts";

const validTargets = () => ({
	seasons: [2023],
	source: "fixture",
	sample: { games: 1, teamGames: 2, scrimmagePlays: 3, fourthDowns: 4 },
	metrics: Object.fromEntries(
		METRICS.map((m) => [m.id, { value: 1, n: 100, se: 0.1 }]),
	),
	dispersion: Object.fromEntries(
		PLAYER_STATS.map((s) => [s.id, { n: 10, mean: 1, sd: 1, p10: 0, p90: 2 }]),
	),
	stability: Object.fromEntries(
		PLAYER_STATS.map((s) => [s.id, { r: 0.5, n: 10 }]),
	),
});

describe("parseTargets", () => {
	test("accepts a complete file", () => {
		const parsed = parseTargets(validTargets());
		assert.strictEqual(parsed.metrics["points_per_game"]?.value, 1);
	});

	test("accepts null values and missing standard errors", () => {
		const targets = validTargets();
		// A null value is what the JSON holds for an empty metric, which the Targets type does not allow
		targets.metrics["points_per_game"] = { value: null, n: 0 } as never;
		assert.isNull(parseTargets(targets).metrics["points_per_game"]?.value);
	});

	test("names the missing metric", () => {
		const targets = validTargets();
		delete targets.metrics["points_per_game"];
		assert.throws(() => parseTargets(targets), /metrics\.points_per_game/);
	});

	test("rejects a non-numeric value", () => {
		const targets = validTargets();
		// The invalid input the parser must reject, which the Targets type does not allow
		targets.metrics["points_per_game"] = { value: "22", n: 1 } as never;
		assert.throws(() => parseTargets(targets), /points_per_game\.value/);
	});

	test("rejects a file that is not an object", () => {
		assert.throws(() => parseTargets([]), /the file/);
		assert.throws(() => parseTargets(null), /the file/);
	});

	test("rejects a missing section", () => {
		const targets: Record<string, unknown> = { ...validTargets() };
		delete targets["stability"];
		assert.throws(() => parseTargets(targets), /stability/);
	});
});

describe("the committed targets.json", () => {
	test("parses and has a value for every metric", () => {
		const parsed = parseTargets(targetsJson);
		for (const metric of METRICS) {
			assert.isDefined(parsed.metrics[metric.id], metric.id);
		}
		for (const stat of PLAYER_STATS) {
			assert.isDefined(parsed.dispersion[stat.id], stat.id);
			assert.isDefined(parsed.stability[stat.id], stat.id);
		}
	});
});
