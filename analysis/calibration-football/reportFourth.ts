import { escapeHtml, renderChart } from "./chart.ts";
import type { Comparison, Comparisons } from "./compare.ts";
import {
	CONVERSION_ID,
	CONVERSION_LABEL,
	DISTANCES,
	MEASURES,
	ZONES,
	fourthDownMetricId,
} from "./fourthDown.ts";
import { formatNumber } from "./format.ts";
import { fourthDownCharts } from "./reportCharts.ts";
import { findScalar } from "./reportShared.ts";
import { renderTable } from "./reportTables.ts";

const renderCell = (c: Comparison | undefined) => {
	if (!c) {
		return "<td></td>";
	}
	const sim = formatNumber("pct", c.sim.value);
	const nfl = formatNumber("pct", c.nfl.value);
	const tone = c.status ?? "na";
	return `<td class="cell ${tone}"><b>${sim}</b> / ${nfl}<small>n ${c.sim.n} / ${c.nfl.n}</small></td>`;
};

const renderFourthMatrix = (
	comparisons: Comparisons,
	measureId: string,
	title: string,
) => {
	const rows = DISTANCES.map((distance) => {
		const cells = ZONES.map((zone) =>
			renderCell(
				findScalar(comparisons, fourthDownMetricId(measureId, distance, zone)),
			),
		).join("");
		return `<tr><td>${escapeHtml(distance.label)}</td>${cells}</tr>`;
	});
	const headers = ["", ...ZONES.map((z) => escapeHtml(z.label))];
	return `<h3>${escapeHtml(title)}</h3>\n${renderTable(headers, rows)}`;
};

export const renderFourthDown = (comparisons: Comparisons) => {
	const matrices = [
		...MEASURES.map((m) => ({ id: m.id, title: m.label })),
		{ id: CONVERSION_ID, title: CONVERSION_LABEL },
	].map((m) => renderFourthMatrix(comparisons, m.id, m.title));
	const charts = fourthDownCharts(comparisons).map(renderChart);
	return [
		"<p>Each cell shows the simulation value in bold, then the NFL value, then the number of plays (sim / NFL). Shares are of all 4th down punts, field goal attempts and go for it plays in that cell.</p>",
		...charts,
		...matrices,
	].join("\n");
};
