import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { assert, describe, test } from "vitest";
import type { GmEvidence } from "../../../common/executiveEvidenceTypes.ts";
import { copy } from "../../copy.ts";
import { METRICS } from "./labels.ts";
import { metricRows, valueText } from "./metricRows.ts";
import { Strategy } from "./Strategy.tsx";

type Metric = GmEvidence["metrics"][number];

const metric = (key: string, overrides: Partial<Metric> = {}): Metric =>
	({
		key,
		value: 0.4,
		base: 6,
		percentile: 62,
		median: 0.3,
		rank: 4,
		league: [0.1, 0.3, 0.4, 0.5, 0.6],
		...overrides,
	}) as Metric;

const render = (metrics: Metric[]) =>
	renderToStaticMarkup(
		createElement(Strategy, {
			strategy: {
				status: "ready",
				evidence: { metrics, arrivedCount: 3, rosterCount: 53 },
			},
		}),
	);

describe("Strategy", () => {
	test("states without metrics read as an empty state", () => {
		const loading = renderToStaticMarkup(
			createElement(Strategy, { strategy: { status: "loading" } }),
		);
		assert.include(loading, copy.gm.strategy.loading);
		assert.include(render([]), copy.gm.strategy.noTeam);
	});
});

describe("metric text", () => {
	test("money, years and shares are formatted like their neighbors", () => {
		assert.equal(valueText(METRICS.contractYears!, 2.84), "2.8 years");
		assert.equal(valueText(METRICS.draftAge!, 0.25), "25.0%");
		assert.equal(valueText(METRICS.avgSigningAmount!, 4500), "$4.5M");
	});

	test("a missing median leaves only the base", () => {
		const [row] = metricRows(
			[metric("firstsSent", { median: null, base: 1 })],
			METRICS.firstsSent!.group,
		);
		assert.equal(row?.note, "1 trade");
	});

	test("rows keep only the metrics of their group", () => {
		const rows = metricRows(
			[metric("capRoom"), metric("draftAge")],
			"exposure",
		);
		assert.deepEqual(
			rows.map((row) => row.key),
			["capRoom"],
		);
	});
});
