import { clamp } from "@fne/kernel";
import { useState, type ReactNode } from "react";
import {
	Frame,
	ChartTooltip,
	XTitle,
	YGrid,
	type ChartTip,
	type Plot,
	RefLine,
} from "./Chart.tsx";
import { linear, niceDomain, ticks, type Domain } from "./scale.ts";

export type ColumnDatum = {
	id: number;
	label: string;
	value: number;
	tip: ReactNode;
	muted?: boolean;
};

type Props = {
	columns: ColumnDatum[];
	reference?: number;
	yLabel: string;
	format: (v: number) => string;
	lowerIsBetter?: boolean;
	height: number;
	label: string;
	// The rows labels may take when they are wider than a slot, such as a college schedule's four-letter names. Labels that fit use one
	labelRows?: number;
	// A title under the week labels, so the chart ends where a scatter with an x axis title ends
	axisLabel?: string;
	// Grow to the height the panel has left, as beside a taller panel in the same row
	fill?: boolean;
};

const MARGIN = { top: 30, right: 12, bottom: 26, left: 40 };
const AXIS_TITLE_ROOM = 20;
export const TITLED_TOP = MARGIN.top;
export const TITLED_BOTTOM = MARGIN.bottom + AXIS_TITLE_ROOM;
const AXIS_TITLE_OFFSET = 40;
const GAP_SHARE = 0.28;
const MAX_BAR = 26;
const CORNER = 2;
// Narrower slots than this skip labels, so neighbors never overlap
const MIN_LABEL_SLOT = 34;
const LABEL_BASELINE = 17;
const LABEL_ROW_HEIGHT = 14;

// Capital letters at the label size and the air between two neighbors, set so a label of four letters needs the slot every chart already gives one
const LABEL_CHAR_WIDTH = 8;
const LABEL_GAP = 2;

// The slot the longest label needs to stand beside a neighbor on one row
export const labelSlotOf = (labels: readonly string[]) =>
	Math.max(
		MIN_LABEL_SLOT,
		Math.max(0, ...labels.map((text) => text.length)) * LABEL_CHAR_WIDTH +
			LABEL_GAP,
	);

// The row a column's label is printed on, or undefined for a label that is skipped. Labels that fit side by side stay on the first row. Narrower slots alternate over the rows allowed, so two labels on one row stand a slot further apart for each row used.
export const labelRowOf = (
	index: number,
	slot: number,
	rows: number,
	minSlot = MIN_LABEL_SLOT,
) => {
	const used = Math.min(rows, Math.max(1, Math.ceil(minSlot / slot)));
	const every = Math.max(1, Math.ceil(minSlot / (slot * used)));
	return index % every === 0 ? (index / every) % used : undefined;
};

const marginFor = (rows: number, titled: boolean) => ({
	...MARGIN,
	bottom:
		MARGIN.bottom +
		(rows - 1) * LABEL_ROW_HEIGHT +
		(titled ? AXIS_TITLE_ROOM : 0),
});

const isGood = (value: number, reference: number, lowerIsBetter: boolean) =>
	lowerIsBetter ? value <= reference : value >= reference;

const fillOf = (
	column: ColumnDatum,
	reference: number | undefined,
	lowerIsBetter: boolean,
) => {
	const accent =
		!column.muted &&
		(reference === undefined || isGood(column.value, reference, lowerIsBetter));
	return accent ? "var(--accent)" : "var(--mark-grey)";
};

const ColumnLabel = ({
	x,
	base,
	row,
	text,
}: {
	x: number;
	base: number;
	row: number | undefined;
	text: string;
}) =>
	row === undefined ? null : (
		<text
			x={x}
			y={base + LABEL_BASELINE + row * LABEL_ROW_HEIGHT}
			textAnchor="middle"
		>
			{text}
		</text>
	);

type ColumnGeometry = {
	slot: number;
	bar: number;
	plotHeight: number;
	y: (v: number) => number;
	base: number;
	xOf: (i: number) => number;
};

type ColumnItemProps = {
	column: ColumnDatum;
	index: number;
	geometry: ColumnGeometry;
	fillColor: string;
	row: number | undefined;
	setTip: (tip: ChartTip | undefined) => void;
};

const ColumnItem = ({
	column: c,
	index: i,
	geometry: { slot, bar, plotHeight, y, base, xOf },
	fillColor,
	row,
	setTip,
}: ColumnItemProps) => (
	<g
		onMouseEnter={() =>
			setTip({
				left: xOf(i) + bar / 2 + MARGIN.left,
				top: y(c.value) + MARGIN.top,
				content: c.tip,
			})
		}
		onMouseLeave={() => setTip(undefined)}
	>
		<rect x={i * slot} width={slot} height={plotHeight} fill="transparent" />
		<rect
			x={xOf(i)}
			y={Math.min(base, y(c.value))}
			width={bar}
			height={Math.abs(base - y(c.value))}
			rx={CORNER}
			fill={fillColor}
		/>
		<ColumnLabel
			x={xOf(i) + bar / 2}
			base={plotHeight}
			row={row}
			text={c.label}
		/>
	</g>
);

type ColumnBarsProps = {
	columns: ColumnDatum[];
	geometry: ColumnGeometry;
	reference: number | undefined;
	lowerIsBetter: boolean;
	rowOf: (i: number) => number | undefined;
	setTip: (tip: ChartTip | undefined) => void;
};

const ColumnBars = ({
	columns,
	geometry,
	reference,
	lowerIsBetter,
	rowOf,
	setTip,
}: ColumnBarsProps) =>
	columns.map((c, i) => (
		<ColumnItem
			key={c.id}
			column={c}
			index={i}
			geometry={geometry}
			fillColor={fillOf(c, reference, lowerIsBetter)}
			row={rowOf(i)}
			setTip={setTip}
		/>
	));

type ColumnsPlotProps = Pick<
	Props,
	| "columns"
	| "reference"
	| "yLabel"
	| "format"
	| "lowerIsBetter"
	| "labelRows"
	| "axisLabel"
> & {
	plot: Plot;
	dom: Domain;
	setTip: (tip: ChartTip | undefined) => void;
};

const ColumnsPlot = ({
	plot,
	dom,
	columns,
	reference,
	yLabel,
	format,
	lowerIsBetter = false,
	labelRows = 1,
	axisLabel,
	setTip,
}: ColumnsPlotProps) => {
	const slot = plot.inner.width / Math.max(1, columns.length);
	const labelSlot = labelSlotOf(columns.map((c) => c.label));
	const bar = Math.min(MAX_BAR, slot * (1 - GAP_SHARE));
	const y = linear(dom, [plot.inner.height, 0]);
	const base = y(clamp(0, dom[0], dom[1]));
	const xOf = (i: number) => i * slot + (slot - bar) / 2;
	const geometry = { slot, bar, plotHeight: plot.inner.height, y, base, xOf };
	return (
		<>
			<text className="ds-label" x={-MARGIN.left} y={-16}>
				{yLabel}
			</text>
			<YGrid
				values={ticks(dom, 3)}
				y={y}
				width={plot.inner.width}
				format={format}
			/>
			<ColumnBars
				columns={columns}
				geometry={geometry}
				reference={reference}
				lowerIsBetter={lowerIsBetter}
				rowOf={(i) => labelRowOf(i, slot, labelRows, labelSlot)}
				setTip={setTip}
			/>
			{reference === undefined ? null : (
				<RefLine y1={y(reference)} x2={plot.inner.width} tone="ink" />
			)}
			<XTitle plot={plot} text={axisLabel} offset={AXIS_TITLE_OFFSET} />
		</>
	);
};

export const Columns = ({
	columns,
	reference,
	yLabel,
	format,
	lowerIsBetter = false,
	height,
	label,
	labelRows = 1,
	axisLabel,
	fill,
}: Props) => {
	const [tip, setTip] = useState<ChartTip>();
	const dom = niceDomain([
		0,
		...(reference === undefined ? [] : [reference]),
		...columns.map((c) => c.value),
	]);
	return (
		<Frame
			height={height}
			fill={fill}
			label={label}
			margin={marginFor(labelRows, axisLabel !== undefined)}
			overlay={<ChartTooltip tip={tip} />}
		>
			{(plot) => (
				<ColumnsPlot
					plot={plot}
					dom={dom}
					columns={columns}
					reference={reference}
					yLabel={yLabel}
					format={format}
					lowerIsBetter={lowerIsBetter}
					labelRows={labelRows}
					axisLabel={axisLabel}
					setTip={setTip}
				/>
			)}
		</Frame>
	);
};
