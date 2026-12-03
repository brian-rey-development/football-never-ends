export type Bar = { label: string; sim: number | null; nfl: number | null };

export type ChartSpec = {
	title: string;
	xLabel: string;
	yLabel: string;
	bars: Bar[];
	decimals?: number;
};

export const SIM_COLOR = "#0072B2";
export const NFL_COLOR = "#E69F00";
export const TEXT_COLOR = "#1f2933";
export const MUTED_COLOR = "#52606d";
export const GRID_COLOR = "#d9dee4";

const CHART = {
	width: 760,
	height: 380,
	left: 64,
	right: 20,
	top: 44,
	bottom: 76,
	groupFill: 0.7,
	ticks: 5,
	labelSize: 12,
	headroom: 1.1,
};

const NICE_STEPS = [1, 2, 5, 10];
const DEFAULT_DECIMALS = 1;
const MISSING_LABEL = "n/a";
const LABEL_OFFSET = 5;

export const escapeHtml = (text: string) =>
	text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");

export type Axis = { step: number; min: number; max: number };

export const niceAxis = (lowest: number, highest: number): Axis => {
	const low = Math.min(lowest, 0);
	const high = Math.max(highest, 0);
	const raw =
		(Math.max(high - low, Number.EPSILON) * CHART.headroom) / CHART.ticks;
	const magnitude = 10 ** Math.floor(Math.log10(raw));
	const step = (NICE_STEPS.find((s) => s * magnitude >= raw) ?? 10) * magnitude;
	const min = Math.floor(low / step) * step;
	const max = Math.max(
		Math.ceil((high * CHART.headroom) / step) * step,
		min + step,
	);
	return { step, min, max };
};

export const tickDecimals = (step: number) =>
	Math.max(0, -Math.floor(Math.log10(step)));

export const axisTicks = (axis: Axis): number[] => {
	const count = Math.round((axis.max - axis.min) / axis.step);
	return Array.from({ length: count + 1 }, (_, i) => axis.min + i * axis.step);
};

const text = (
	x: number,
	y: number,
	content: string,
	attrs = 'text-anchor="middle"',
) =>
	`<text x="${x}" y="${y}" ${attrs} font-size="${CHART.labelSize}" fill="${TEXT_COLOR}">${escapeHtml(content)}</text>`;

type Layout = {
	groupW: number;
	scale: (v: number) => number;
	decimals: number;
	axis: Axis;
};

const renderGrid = (layout: Layout, plotW: number) =>
	axisTicks(layout.axis)
		.map((tick) => {
			const y = layout.scale(tick);
			const label = tick.toFixed(tickDecimals(layout.axis.step));
			return [
				`<line x1="${CHART.left}" x2="${CHART.left + plotW}" y1="${y}" y2="${y}" stroke="${GRID_COLOR}"/>`,
				text(CHART.left - 8, y + 4, label, 'text-anchor="end"'),
			].join("");
		})
		.join("");

const renderBar = (
	x: number,
	value: number | null,
	width: number,
	layout: Layout,
	color: string,
) => {
	const base = layout.scale(0);
	if (value === null) {
		return text(x + width / 2, base - LABEL_OFFSET, MISSING_LABEL);
	}
	const end = layout.scale(value);
	const labelY =
		value >= 0 ? end - LABEL_OFFSET : end + CHART.labelSize + LABEL_OFFSET;
	return [
		`<rect x="${x}" y="${Math.min(base, end)}" width="${width}" height="${Math.abs(base - end)}" fill="${color}" rx="2"/>`,
		text(x + width / 2, labelY, value.toFixed(layout.decimals)),
	].join("");
};

const renderGroup = (bar: Bar, index: number, layout: Layout) => {
	const { groupW } = layout;
	const barW = (groupW * CHART.groupFill) / 2;
	const start =
		CHART.left + index * groupW + (groupW * (1 - CHART.groupFill)) / 2;
	const labelY = layout.scale(layout.axis.min) + 20;
	return [
		renderBar(start, bar.sim, barW, layout, SIM_COLOR),
		renderBar(start + barW, bar.nfl, barW, layout, NFL_COLOR),
		text(CHART.left + index * groupW + groupW / 2, labelY, bar.label),
	].join("");
};

const renderLegend = () =>
	[
		`<rect x="${CHART.left}" y="12" width="14" height="14" fill="${SIM_COLOR}" rx="2"/>`,
		text(CHART.left + 20, 24, "Simulation", 'text-anchor="start"'),
		`<rect x="${CHART.left + 120}" y="12" width="14" height="14" fill="${NFL_COLOR}" rx="2"/>`,
		text(CHART.left + 140, 24, "NFL", 'text-anchor="start"'),
	].join("");

const presentValues = (bars: readonly Bar[]) =>
	bars.flatMap((b) => [b.sim, b.nfl]).filter((v): v is number => v !== null);

const makeLayout = (spec: ChartSpec, plotW: number, plotH: number): Layout => {
	const values = presentValues(spec.bars);
	const axis = niceAxis(Math.min(...values, 0), Math.max(...values, 0));
	return {
		groupW: plotW / spec.bars.length,
		scale: (v) =>
			CHART.top + plotH - (plotH * (v - axis.min)) / (axis.max - axis.min),
		decimals: spec.decimals ?? DEFAULT_DECIMALS,
		axis,
	};
};

const renderAxisTitle = (yLabel: string, plotH: number) => {
	const yMid = CHART.top + plotH / 2;
	return `<text transform="translate(16 ${yMid}) rotate(-90)" text-anchor="middle" font-size="${CHART.labelSize}" fill="${MUTED_COLOR}">${escapeHtml(yLabel)}</text>`;
};

export const renderChart = (spec: ChartSpec) => {
	const plotW = CHART.width - CHART.left - CHART.right;
	const plotH = CHART.height - CHART.top - CHART.bottom;
	const layout = makeLayout(spec, plotW, plotH);
	const groups = spec.bars.map((b, i) => renderGroup(b, i, layout));
	const svgBody = [
		renderLegend(),
		renderGrid(layout, plotW),
		...groups,
		text(CHART.left + plotW / 2, CHART.height - 16, spec.xLabel),
		renderAxisTitle(spec.yLabel, plotH),
	].join("\n");
	return `<figure>
<figcaption>${escapeHtml(spec.title)}</figcaption>
<svg viewBox="0 0 ${CHART.width} ${CHART.height}" role="img" aria-label="${escapeHtml(spec.title)}" xmlns="http://www.w3.org/2000/svg">
${svgBody}
</svg>
</figure>`;
};
