import { clamp } from "@fne/kernel";
import { useState } from "react";
import {
	Frame,
	ChartTooltip,
	XTitle,
	YGrid,
	type ChartTip,
	type Margin,
	type Plot,
} from "./Chart.tsx";
import { Key, KeyItem } from "./Key.tsx";
import { linear, niceDomain, ticks } from "./scale.ts";
import { stack, type Stacked } from "./stackMath.ts";
import {
	CategoryLabel,
	referenceRoom,
	ReferenceMark,
	type Reference,
} from "./Waterfall.tsx";
import type { Domain } from "./scale.ts";
import { fitsSlot, givesWay } from "./labelFit.ts";

export type StackTone = "accent" | "ink" | "grey" | "light" | "worse";

export type StackSeries = { key: string; label: string; tone: StackTone };

export type StackedColumn = {
	key: string;
	label: string;
	segments: readonly { key: string; value: number }[];
	muted?: boolean;
};

type Props = {
	columns: readonly StackedColumn[];
	series: readonly StackSeries[];
	reference?: Reference;
	format: (v: number) => string;
	yTitle: string;
	xTitle?: string;
	height: number;
	label: string;
};

const TONE_VAR: Record<StackTone, string> = {
	accent: "var(--accent)",
	ink: "var(--ink-3)",
	grey: "var(--ink-4)",
	light: "var(--line)",
	worse: "var(--worse)",
};

const MARGIN: Margin = { top: 28, right: 12, bottom: 28, left: 48 };
const X_TITLE_ROOM = 20;
const MAX_BAR = 64;
const BAR_SHARE = 0.62;
const CORNER = 2;
const GRID_TICKS = 3;
const Y_TITLE_Y = -16;
const TOTAL_GAP = 6;
const CATEGORY_LINE_HEIGHT = 14;

const marginFor = (
	reference: Reference | undefined,
	titled: boolean,
): Margin => ({
	...MARGIN,
	bottom: MARGIN.bottom + CATEGORY_LINE_HEIGHT + (titled ? X_TITLE_ROOM : 0),
	right: MARGIN.right + referenceRoom(reference),
});

const TipBody = ({
	column,
	series,
	stacked,
	format,
}: {
	column: StackedColumn;
	series: readonly StackSeries[];
	stacked: Stacked;
	format: (v: number) => string;
}) => (
	<>
		<b>{column.label}</b>
		{stacked.rects
			.filter((r) => r.columnKey === column.key && r.value > 0)
			.reverse()
			.map((r) => (
				<span key={r.seriesKey} className="ds-stack-tip-row">
					<span>{series.find((s) => s.key === r.seriesKey)?.label}</span>
					<span>{format(r.value)}</span>
				</span>
			))}
		<span className="ds-stack-tip-row ds-stack-tip-total">
			<span>{format(stacked.totals[column.key] ?? 0)}</span>
		</span>
	</>
);

const toneOf = (series: readonly StackSeries[], key: string) =>
	TONE_VAR[series.find((s) => s.key === key)?.tone ?? "grey"];

type Layout = {
	slot: number;
	bar: number;
	crowded: boolean;
	left: (i: number) => number;
	y: (v: number) => number;
};

const Pile = ({
	column,
	series,
	stacked,
	layout,
	index,
}: {
	column: StackedColumn;
	series: readonly StackSeries[];
	stacked: Stacked;
	layout: Layout;
	index: number;
}) => (
	<>
		{stacked.rects
			.filter((r) => r.columnKey === column.key && r.value > 0)
			.map((r) => (
				<rect
					key={r.seriesKey}
					className="ds-stack-seg"
					x={layout.left(index)}
					y={layout.y(r.y1)}
					width={layout.bar}
					height={Math.max(1, layout.y(r.y0) - layout.y(r.y1))}
					rx={CORNER}
					fill={toneOf(series, r.seriesKey)}
				/>
			))}
	</>
);

const TotalLabel = ({
	x,
	y,
	total,
	format,
}: {
	x: number;
	y: number;
	total: number;
	format: (v: number) => string;
}) => (
	<text className="ds-em" x={x} y={y} textAnchor="middle">
		{format(total)}
	</text>
);

type GroupShared = {
	plotHeight: number;
	layout: Layout;
	series: readonly StackSeries[];
	stacked: Stacked;
	format: (v: number) => string;
	onTip: (tip: ChartTip | undefined) => void;
};

const columnTip = (
	column: StackedColumn,
	center: number,
	total: number,
	{ layout, series, stacked, format }: GroupShared,
): ChartTip => ({
	left: center + MARGIN.left,
	top: layout.y(total) + MARGIN.top,
	content: (
		<TipBody
			column={column}
			series={series}
			stacked={stacked}
			format={format}
		/>
	),
});

const ColumnGroup = ({
	column,
	index,
	shared,
}: {
	column: StackedColumn;
	index: number;
	shared: GroupShared;
}) => {
	const { plotHeight, layout, series, stacked, format, onTip } = shared;
	const total = stacked.totals[column.key] ?? 0;
	const center = layout.left(index) + layout.bar / 2;
	return (
		<g
			className={column.muted ? "ds-stack-muted" : undefined}
			onMouseEnter={() => onTip(columnTip(column, center, total, shared))}
			onMouseLeave={() => onTip(undefined)}
		>
			<rect
				x={index * layout.slot}
				width={layout.slot}
				height={plotHeight}
				fill="transparent"
			/>
			<Pile {...{ column, series, stacked, layout, index }} />
			{givesWay(index, layout.crowded) ? null : (
				<TotalLabel
					x={center}
					y={layout.y(total) - TOTAL_GAP}
					total={total}
					format={format}
				/>
			)}
			<CategoryLabel
				x={center}
				top={plotHeight}
				text={column.label}
				slot={layout.slot}
			/>
		</g>
	);
};

const layoutOf = (plot: Plot, count: number, dom: Domain): Layout => {
	const slot = plot.inner.width / Math.max(1, count);
	const bar = Math.min(MAX_BAR, slot * BAR_SHARE);
	return {
		slot,
		bar,
		crowded: false,
		left: (i) => i * slot + (slot - bar) / 2,
		y: linear(dom, [plot.inner.height, 0]),
	};
};

type StackedPlotProps = Pick<
	Props,
	"columns" | "series" | "reference" | "format" | "yTitle" | "xTitle"
> & {
	plot: Plot;
	dom: Domain;
	stacked: Stacked;
	onTip: (tip: ChartTip | undefined) => void;
};

const crowdedLayoutOf = (
	plot: Plot,
	columns: readonly StackedColumn[],
	dom: Domain,
	stacked: Stacked,
	format: (v: number) => string,
): Layout => {
	const base = layoutOf(plot, columns.length, dom);
	return {
		...base,
		crowded: !fitsSlot(
			columns.map((c) => format(stacked.totals[c.key] ?? 0)),
			base.slot,
		),
	};
};

type YBackdropProps = {
	plot: Plot;
	dom: Domain;
	y: (v: number) => number;
	format: (v: number) => string;
	title: string | undefined;
};

const YBackdrop = ({ plot, dom, y, format, title }: YBackdropProps) => (
	<>
		<text className="ds-label" x={-MARGIN.left} y={Y_TITLE_Y}>
			{title}
		</text>
		<YGrid
			values={ticks(dom, GRID_TICKS)}
			y={y}
			width={plot.inner.width}
			format={format}
		/>
	</>
);

const StackedPlot = ({
	plot,
	dom,
	columns,
	series,
	stacked,
	reference,
	format,
	yTitle,
	xTitle,
	onTip,
}: StackedPlotProps) => {
	const layout = crowdedLayoutOf(plot, columns, dom, stacked, format);
	const shared = {
		plotHeight: plot.inner.height,
		layout,
		series,
		stacked,
		format,
		onTip,
	};
	return (
		<>
			<YBackdrop
				plot={plot}
				dom={dom}
				y={layout.y}
				format={format}
				title={yTitle}
			/>
			{columns.map((column, index) => (
				<ColumnGroup
					key={column.key}
					column={column}
					index={index}
					shared={shared}
				/>
			))}
			{reference ? (
				<ReferenceMark
					reference={reference}
					y={layout.y}
					width={plot.inner.width}
				/>
			) : null}
			<XTitle plot={plot} text={xTitle} />
		</>
	);
};

// The key names only what the chart draws, so a kind with no money anywhere never reads as present
const drawnKeys = (columns: readonly StackedColumn[]) =>
	new Set(
		columns.flatMap((c) =>
			c.segments.filter((seg) => seg.value > 0).map((seg) => seg.key),
		),
	);

const SeriesKey = ({
	series,
	drawn,
}: {
	series: readonly StackSeries[];
	drawn: ReadonlySet<string>;
}) => (
	<Key>
		{series
			.filter((s) => drawn.has(s.key))
			.map((s) => (
				<KeyItem key={s.key} kind="square" color={TONE_VAR[s.tone]}>
					{s.label}
				</KeyItem>
			))}
	</Key>
);

// The composition of a total per category, such as cap commitments by season split by position group and dead money. The reference line is the limit the stacks are held against, and the key is built from the series
export const StackedColumns = ({
	columns,
	series,
	reference,
	format,
	yTitle,
	xTitle,
	height,
	label,
}: Props) => {
	const [tip, setTip] = useState<ChartTip>();
	const stacked = stack(columns, series);
	const drawn = drawnKeys(columns);
	const dom = niceDomain([0, stacked.max, reference?.value ?? 0], GRID_TICKS);
	return (
		<div className="ds-stackcol">
			<Frame
				height={height}
				label={label}
				margin={marginFor(reference, xTitle !== undefined)}
				overlay={<ChartTooltip tip={tip} />}
			>
				{(plot) => (
					<StackedPlot
						plot={plot}
						dom={dom}
						columns={columns}
						series={series}
						stacked={stacked}
						reference={reference}
						format={format}
						yTitle={yTitle}
						xTitle={xTitle}
						onTip={setTip}
					/>
				)}
			</Frame>
			<SeriesKey series={series} drawn={drawn} />
		</div>
	);
};

export type StackedBarSegment = {
	value: number;
	label: string;
	tone: StackTone;
};

const PERCENT = 100;

const share = (value: number, [lo, hi]: Domain) =>
	clamp(((value - lo) / (hi - lo || 1)) * PERCENT, 0, PERCENT);

// One total split into parts on an absolute scale, so rows of a table compare by length. The tick marks a limit such as the cap, and each part names itself for screen readers
export const StackedBar = ({
	segments,
	domain,
	reference,
	label,
}: {
	segments: readonly StackedBarSegment[];
	domain: Domain;
	reference?: Reference;
	label: string;
}) => {
	const title = [
		label,
		...segments.map((s) => s.label),
		...(reference ? [reference.label] : []),
	].join(", ");
	const edges = segments.reduce<number[]>(
		(acc, s) => [...acc, (acc.at(-1) ?? 0) + Math.max(0, s.value)],
		[],
	);
	return (
		<span className="ds-stackbar" role="img" aria-label={title} title={title}>
			<span className="ds-stackbar-track">
				{segments.map((s, i) => {
					const from = share(i === 0 ? 0 : edges[i - 1]!, domain);
					return (
						<i
							key={s.label}
							className={`ds-stackbar-${s.tone}`}
							style={{
								left: `${from}%`,
								width: `${share(edges[i]!, domain) - from}%`,
							}}
						/>
					);
				})}
			</span>
			{reference ? (
				<b style={{ left: `${share(reference.value, domain)}%` }} />
			) : null}
		</span>
	);
};
