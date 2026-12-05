import { readFile } from "node:fs/promises";
import { assert, describe, test } from "vitest";
import { formatSource } from "../generated.ts";
import { METRICS } from "../metrics.ts";
import { parseTargets } from "../targets.ts";
import { NFL_SAMPLE_GAMES, RATES } from "./rates.ts";
import { ratesSource } from "./ratesSource.ts";

const read = (name: string) => readFile(new URL(name, import.meta.url), "utf8");

const targets = async () =>
	parseTargets(JSON.parse(await read("../targets.json")));

describe("the committed rates table", () => {
	test("is what build-rates.ts writes from targets.json, so the two cannot drift", async () => {
		const source = await formatSource("rates.ts", ratesSource(await targets()));
		assert.strictEqual(await read("./rates.ts"), source);
	});

	test("has one rate for every metric, with the nflverse target and its error", async () => {
		assert.deepStrictEqual(
			RATES.map((r) => r.id),
			METRICS.map((m) => m.id),
		);
		const { metrics, sample } = await targets();
		assert.strictEqual(NFL_SAMPLE_GAMES, sample.games);
		for (const rate of RATES) {
			assert.strictEqual(rate.target, metrics[rate.id]?.value);
			assert.strictEqual(rate.se, metrics[rate.id]?.se);
		}
	});
});
