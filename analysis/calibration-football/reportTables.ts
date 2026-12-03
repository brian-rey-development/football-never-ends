import { escapeHtml } from "./chart.ts";
import {
	correlationMeasurement,
	sdMeasurement,
	type Comparison,
	type DispersionComparison,
	type StabilityComparison,
} from "./compare.ts";
import { formatDelta, formatInterval, formatNumber } from "./format.ts";
import { NA, STATUS_LABEL, SUMMARY_IDS } from "./reportShared.ts";
import type { RatingLink, SimOnlyRow, Status } from "./types.ts";

export const renderChip = (status: Status | undefined) =>
	status === undefined
		? `<span class="chip na">${NA}</span>`
		: `<span class="chip ${status}">${STATUS_LABEL[status]}</span>`;

const renderRow = (c: Comparison) => `<tr>
<td>${escapeHtml(c.metric.label)}</td>
<td class="num">${escapeHtml(formatInterval(c.metric.unit, c.sim))}</td>
<td class="num">${escapeHtml(formatInterval(c.metric.unit, c.nfl))}</td>
<td class="num">${formatDelta(c.metric.unit, c.delta, c.nfl.value)}</td>
<td>${renderChip(c.status)}</td>
</tr>`;

export const renderTable = (
	headers: readonly string[],
	rows: readonly string[],
) => {
	const head = headers
		.map((h, i) => `<th class="${i === 0 ? "" : "num"}">${escapeHtml(h)}</th>`)
		.join("");
	return `<table>\n<thead><tr>${head}</tr></thead>\n<tbody>\n${rows.join("\n")}\n</tbody>\n</table>`;
};

export const renderSummaryTable = (scalars: readonly Comparison[]) =>
	renderTable(
		["Metric", "Sim", "NFL", "Delta", "Status"],
		scalars.filter((c) => SUMMARY_IDS.has(c.metric.id)).map(renderRow),
	);

const countStatus = (statuses: readonly (Status | undefined)[], s: Status) =>
	statuses.filter((status) => status === s).length;

export const renderCounts = (statuses: readonly (Status | undefined)[]) =>
	(["ok", "warn", "off"] as const)
		.map(
			(s) =>
				`<span class="chip ${s}">${STATUS_LABEL[s]} ${countStatus(statuses, s)}</span>`,
		)
		.join(" ");

const dispersionRows = (c: DispersionComparison) => {
	const unit = c.stat.unit;
	const cells = (d: DispersionComparison["sim"]) =>
		[
			d.n.toString(),
			formatNumber(unit, d.mean),
			formatInterval(unit, sdMeasurement(d)),
			formatNumber(unit, d.p10),
			formatNumber(unit, d.p90),
		]
			.map((v) => `<td class="num">${escapeHtml(v)}</td>`)
			.join("");
	return [
		`<tr><td rowspan="2">${escapeHtml(c.stat.label)}</td><td>Sim</td>${cells(c.sim)}<td rowspan="2">${renderChip(c.sdStatus)}</td></tr>`,
		`<tr><td>NFL</td>${cells(c.nfl)}</tr>`,
	].join("\n");
};

export const renderDispersionTable = (
	rows: readonly DispersionComparison[],
) => {
	const headers = [
		"Stat",
		"Source",
		"Players",
		"Mean",
		"SD",
		"P10",
		"P90",
		"SD status",
	];
	return renderTable(headers, rows.map(dispersionRows));
};

const stabilityRow = (c: StabilityComparison) => `<tr>
<td>${escapeHtml(c.stat.label)}</td>
<td class="num">${escapeHtml(formatInterval("corr", correlationMeasurement(c.sim)))}</td>
<td class="num">${escapeHtml(formatInterval("corr", correlationMeasurement(c.nfl)))}</td>
<td class="num">${formatDelta("corr", c.delta, c.nfl.r)}</td>
<td class="num">${c.sim.n}</td>
<td class="num">${c.nfl.n}</td>
<td>${renderChip(c.status)}</td>
</tr>`;

export const renderStabilityTable = (rows: readonly StabilityComparison[]) =>
	renderTable(
		["Stat", "Sim r", "NFL r", "Delta", "Sim pairs", "NFL pairs", "Status"],
		rows.map(stabilityRow),
	);

export const linkText = (l: RatingLink) =>
	formatInterval("corr", correlationMeasurement({ r: l.r, n: l.n }));

export const renderRatingLinks = (links: readonly RatingLink[]) =>
	renderTable(
		["Rating and stat (simulation only)", "r", "Player-seasons"],
		links.map(
			(l) =>
				`<tr><td>${escapeHtml(l.label)}</td><td class="num">${escapeHtml(linkText(l))}</td><td class="num">${l.n}</td></tr>`,
		),
	);

export const renderSimOnly = (rows: readonly SimOnlyRow[]) =>
	renderTable(
		["Simulation only", "Value", "Games"],
		rows.map(
			(row) =>
				`<tr><td>${escapeHtml(row.label)}</td><td class="num">${escapeHtml(formatInterval(row.unit, row.measurement))}</td><td class="num">${row.measurement.n}</td></tr>`,
		),
	);
