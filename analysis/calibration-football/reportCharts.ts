import type { Bar, ChartSpec } from "./chart.ts";
import type {
	Comparisons,
	StabilityComparison,
	DispersionComparison,
} from "./compare.ts";
import {
	CONVERSION_ID,
	DISTANCES,
	ZONES,
	fourthDownMetricId,
} from "./fourthDown.ts";
import {
	CARRY_DISTRIBUTION,
	COMPLETION_DEPTHS,
	PASS_RATE_SITUATIONS,
} from "./metrics.ts";
import { findScalar } from "./reportShared.ts";

const CORRELATION_DECIMALS = 2;

const toBars = (
	comparisons: Comparisons,
	items: readonly { id: string; label: string }[],
): Bar[] =>
	items.map(({ id, label }) => ({
		label,
		sim: findScalar(comparisons, id)?.sim.value ?? null,
		nfl: findScalar(comparisons, id)?.nfl.value ?? null,
	}));

export const summaryCharts = (comparisons: Comparisons): ChartSpec[] => [
	{
		title: "Pass rate by situation",
		xLabel: "Down and distance",
		yLabel: "Dropbacks per scrimmage play (%)",
		bars: toBars(comparisons, PASS_RATE_SITUATIONS),
	},
	{
		title: "Completion % by intended depth",
		xLabel: "Intended pass depth",
		yLabel: "Completions per attempt (%)",
		bars: toBars(comparisons, COMPLETION_DEPTHS),
	},
	{
		title: "Designed carry yards distribution",
		xLabel: "Yards gained on carry",
		yLabel: "Share of carries (%)",
		bars: toBars(comparisons, CARRY_DISTRIBUTION),
	},
];

const spreadBars = (
	rows: readonly DispersionComparison[],
	short: Record<string, string>,
): Bar[] =>
	rows.flatMap((c) => {
		const name = short[c.stat.id] ?? c.stat.label;
		const point = (label: string, key: "p10" | "mean" | "p90") => ({
			label: `${name} ${label}`,
			sim: c.sim[key],
			nfl: c.nfl[key],
		});
		return [point("p10", "p10"), point("mean", "mean"), point("p90", "p90")];
	});

const SHORT_NAMES: Record<string, string> = {
	qb_comp_pct: "QB",
	qb_ypa: "QB",
	rb_ypc: "RB",
	rec_catch_rate: "Rec",
	qb_scramble_rate: "QB scr",
};

export const dispersionCharts = (comparisons: Comparisons): ChartSpec[] => {
	const byUnit = (unit: string) =>
		comparisons.dispersion.filter((c) => c.stat.unit === unit);
	return [
		{
			title: "Spread of player-season rates (p10, mean, p90)",
			xLabel: "QB completion % and receiver catch rate",
			yLabel: "Percent",
			bars: spreadBars(byUnit("pct"), SHORT_NAMES),
		},
		{
			title: "Spread of player-season yardage (p10, mean, p90)",
			xLabel: "QB yards per attempt and RB yards per carry",
			yLabel: "Yards",
			bars: spreadBars(byUnit("yds"), SHORT_NAMES),
			decimals: 2,
		},
	];
};

export const stabilityChart = (
	rows: readonly StabilityComparison[],
): ChartSpec => ({
	title: "Year-to-year stability of player stats",
	xLabel: "Stat",
	yLabel: "Correlation between consecutive seasons (r)",
	decimals: CORRELATION_DECIMALS,
	bars: rows.map((c) => ({ label: c.stat.label, sim: c.sim.r, nfl: c.nfl.r })),
});

const idsByDistance = (measure: string) =>
	DISTANCES.slice(1).map((d) => ({
		id: fourthDownMetricId(measure, d, ZONES[0]!),
		label: d.label,
	}));

const idsByZone = () =>
	ZONES.slice(1).map((z) => ({
		id: fourthDownMetricId("go", DISTANCES[0]!, z),
		label: z.label,
	}));

export const fourthDownCharts = (comparisons: Comparisons): ChartSpec[] => [
	{
		title: "Go for it share by distance",
		xLabel: "Distance to go",
		yLabel: "Share of 4th down plays (%)",
		bars: toBars(comparisons, idsByDistance("go")),
	},
	{
		title: "Go for it share by field zone",
		xLabel: "Field zone",
		yLabel: "Share of 4th down plays (%)",
		bars: toBars(comparisons, idsByZone()),
	},
	{
		title: "Go for it conversion rate by distance",
		xLabel: "Distance to go",
		yLabel: "Conversions per attempt (%)",
		bars: toBars(comparisons, idsByDistance(CONVERSION_ID)),
	},
];
