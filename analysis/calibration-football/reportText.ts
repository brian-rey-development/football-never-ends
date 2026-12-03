import type {
	Comparison,
	Comparisons,
	DispersionComparison,
	StabilityComparison,
} from "./compare.ts";
import { correlationMeasurement, sdMeasurement } from "./compare.ts";
import {
	CONVERSION_ID,
	CONVERSION_LABEL,
	DISTANCES,
	MEASURES,
	ZONES,
	fourthDownMetricId,
} from "./fourthDown.ts";
import { formatDelta, formatInterval, formatNumber } from "./format.ts";
import { linkText } from "./reportTables.ts";
import { findScalar, statusText, SUMMARY_IDS } from "./reportShared.ts";
import type { RatingLink, SimOnlyRow } from "./types.ts";

type TextReportInput = {
	comparisons: Comparisons;
	ratingLinks: readonly RatingLink[];
	simOnly: readonly SimOnlyRow[];
};

const SEPARATOR = "  ";

const alignTable = (rows: readonly string[][]) => {
	const widths = rows[0]!.map((_, i) =>
		Math.max(...rows.map((r) => r[i]!.length)),
	);
	return rows
		.map((r) => r.map((cell, i) => cell.padEnd(widths[i]!)).join(SEPARATOR))
		.join("\n");
};

const textSummary = (scalars: readonly Comparison[]) =>
	alignTable([
		["Metric", "Sim", "NFL", "Delta", "Status"],
		...scalars
			.filter((c) => SUMMARY_IDS.has(c.metric.id))
			.map((c) => [
				c.metric.label,
				formatInterval(c.metric.unit, c.sim),
				formatInterval(c.metric.unit, c.nfl),
				formatDelta(c.metric.unit, c.delta, c.nfl.value),
				statusText(c.status),
			]),
	]);

const textDispersion = (rows: readonly DispersionComparison[]) =>
	alignTable([
		[
			"Player stat",
			"Source",
			"Players",
			"Mean",
			"SD",
			"P10",
			"P90",
			"SD status",
		],
		...rows.flatMap((c) => {
			const cells = (d: DispersionComparison["sim"]) => [
				String(d.n),
				formatNumber(c.stat.unit, d.mean),
				formatInterval(c.stat.unit, sdMeasurement(d)),
				formatNumber(c.stat.unit, d.p10),
				formatNumber(c.stat.unit, d.p90),
			];
			return [
				[c.stat.label, "Sim", ...cells(c.sim), statusText(c.sdStatus)],
				["", "NFL", ...cells(c.nfl), ""],
			];
		}),
	]);

const textStability = (rows: readonly StabilityComparison[]) =>
	alignTable([
		["Player stat", "Sim r", "NFL r", "Sim pairs", "NFL pairs", "Status"],
		...rows.map((c) => [
			c.stat.label,
			formatInterval("corr", correlationMeasurement(c.sim)),
			formatInterval("corr", correlationMeasurement(c.nfl)),
			String(c.sim.n),
			String(c.nfl.n),
			statusText(c.status),
		]),
	]);

const textRatingLinks = (links: readonly RatingLink[]) =>
	alignTable([
		["Rating link (sim only)", "r", "Player-seasons"],
		...links.map((l) => [l.label, linkText(l), String(l.n)]),
	]);

const textSimOnly = (rows: readonly SimOnlyRow[]) =>
	alignTable([
		["Sim only", "Value", "Games"],
		...rows.map((row) => [
			row.label,
			formatInterval(row.unit, row.measurement),
			String(row.measurement.n),
		]),
	]);

const textFourthMatrix = (
	comparisons: Comparisons,
	measureId: string,
	title: string,
) =>
	`${title} (sim / NFL, status)\n${alignTable([
		["", ...ZONES.map((z) => z.label)],
		...DISTANCES.map((distance) => [
			distance.label,
			...ZONES.map((zone) => {
				const c = findScalar(
					comparisons,
					fourthDownMetricId(measureId, distance, zone),
				);
				return c
					? `${formatNumber("pct", c.sim.value)} / ${formatNumber("pct", c.nfl.value)} ${statusText(c.status)} (n ${c.sim.n}/${c.nfl.n})`
					: "";
			}),
		]),
	])}`;

export const renderTextReport = ({
	comparisons,
	ratingLinks,
	simOnly,
}: TextReportInput): string =>
	[
		textSummary(comparisons.scalars),
		textSimOnly(simOnly),
		textDispersion(comparisons.dispersion),
		textStability(comparisons.stability),
		textRatingLinks(ratingLinks),
		...[
			...MEASURES.map((m) => ({ id: m.id, title: `4th down ${m.label}` })),
			{ id: CONVERSION_ID, title: `4th down ${CONVERSION_LABEL}` },
		].map((m) => textFourthMatrix(comparisons, m.id, m.title)),
	].join("\n\n");
