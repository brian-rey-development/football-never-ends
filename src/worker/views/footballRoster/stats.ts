import {
	type RosterStatColumn,
	type MetricDef,
	type StatTotals,
	stat,
	getPositionConfig,
	type PositionConfig,
} from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import { seasonTotals } from "../footballProfile/pool.ts";

// Shown for every position already, so the position tables skip them
const SHARED_KEYS = new Set(["gp", "gs", "av"]);
const NO_CONTEXT = { team: {}, league: {} };

type StatSource = RosterStatColumn & {
	value: (t: StatTotals) => number;
};

const leadMetrics = (config: PositionConfig): MetricDef[] =>
	config.lead.kind === "scatter"
		? [config.lead.x, config.lead.y, config.game]
		: [config.lead.metric, config.game];

const fromMetric = (def: MetricDef): StatSource => ({
	key: def.key,
	label: def.label,
	short: def.short,
	format: def.format,
	value: (t) => def.value(t, NO_CONTEXT),
});

const totalsOf = (config: PositionConfig): StatSource[] =>
	config.career
		.filter((column) => !SHARED_KEYS.has(column.key))
		.map((column) => ({
			key: column.key,
			short: column.label,
			label:
				config.season.find((full) => full.key === column.key)?.label ??
				column.label,
			format: column.format ?? "int",
			value: (t) => stat(t, column.key),
		}));

// Counting stats first, then the rate stats the position is judged by, so a table reads volume then efficiency
const sourcesFor = (pos: string): StatSource[] => {
	const config = getPositionConfig(pos);
	if (!config) {
		return [];
	}
	const metrics = leadMetrics(config).filter((def) => !def.needsContext);
	const unique = [...new Map(metrics.map((def) => [def.key, def])).values()];
	return [...totalsOf(config), ...unique.map(fromMetric)];
};

export const statColumnsFor = (pos: string): RosterStatColumn[] =>
	sourcesFor(pos).map(({ value: _value, ...column }) => column);

export const seasonStats = (p: Player, pos: string, season: number) => {
	const totals = seasonTotals(p, season);
	return {
		gp: stat(totals, "gp"),
		gs: stat(totals, "gs"),
		av: Math.round(stat(totals, "av")),
		stats: Object.fromEntries(
			sourcesFor(pos).map((source) => [source.key, source.value(totals)]),
		),
	};
};
