import { signed } from "@fne/kernel";
import { helpers } from "../../util/helpers.ts";
import { formatProfileValue } from "@fne/football";
import type { GmEvidence } from "../../../common/executiveEvidenceTypes.ts";
import { copy, fill } from "../../copy.ts";
import {
	baseText,
	METRICS,
	type MetricDef,
	type MetricGroup,
} from "./labels.ts";
import { money } from "../../components/domain/money.ts";

export type Metric = GmEvidence["metrics"][number];

export type MetricRowData = {
	key: string;
	def: MetricDef;
	raw: number;
	value: string;
	rank: string;
	league: number[];
	median: number | undefined;
	note: string;
};

const rankText = (rank: number, league: readonly number[], value: number) => {
	const tied = league.filter((v) => v === value).length > 1;
	return fill(tied ? copy.gm.strategy.rankTied : copy.gm.strategy.rank, {
		ordinal: helpers.ordinal(rank),
		total: league.length,
	});
};

// A measure every GM shares says nothing about this one, so it is left out
const varies = (league: readonly number[]) =>
	league.length > 1 && league.some((v) => v !== league[0]);

export const valueText = (def: MetricDef, value: number) => {
	switch (def.format) {
		case "money":
			return money(value);
		case "signed":
			return signed(value, 0);
		case "years":
			return fill(copy.gm.strategy.years, {
				years: formatProfileValue(value, "dec1"),
			});
		default:
			return formatProfileValue(value, def.format);
	}
};

const noteText = (def: MetricDef, metric: Metric) =>
	metric.median === null
		? baseText(def, metric.base)
		: fill(copy.gm.strategy.median, {
				median: valueText(def, metric.median),
				base: baseText(def, metric.base),
			});

const toRow = (metric: Metric, def: MetricDef): MetricRowData[] =>
	metric.base > 0 &&
	metric.value !== null &&
	metric.rank !== null &&
	varies(metric.league)
		? [
				{
					key: metric.key,
					def,
					raw: metric.value,
					value: valueText(def, metric.value),
					rank: rankText(metric.rank, metric.league, metric.value),
					league: metric.league,
					median: metric.median ?? undefined,
					note: noteText(def, metric),
				},
			]
		: [];

// A metric with no base, no value, no rank, no label in this table or the same value for every GM is left out
export const metricRows = (
	metrics: readonly Metric[],
	group: MetricGroup,
): MetricRowData[] =>
	metrics.flatMap((metric) => {
		const def = METRICS[metric.key];
		return def?.group === group ? toRow(metric, def) : [];
	});
