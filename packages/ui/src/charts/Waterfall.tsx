import { MINUS_SIGN } from "@fne/kernel";
import { Frame, RefLine, YGrid, type Margin, type Plot } from "./Chart.tsx";
import { linear, ticks } from "./scale.ts";
import {
	finalLevel,
	runningSteps,
	waterfallDomain,
	wrapLabel,
	type WaterfallBar,
	type WaterfallStep,
} from "./waterfallMath.ts";
import { fitsSlot, givesWay } from "./labelFit.ts";

type Direction = "up" | "down";

type Props = {
	start: { label: string; value: number };
	steps: readonly WaterfallStep[];
	end?: { label: string };
	format: (v: number) => string;
	yTitle: string;
	height: number;
	label: string;
	reference?: Reference;
	goodWhen?: Direction;
};

const MARGIN: Margin = { top: 28, right: 12, bottom: 40, left: 48 };
const REFERENCE_GAP = 8;
const REFERENCE_CHAR_WIDTH = 7;
const REFERENCE_MAX_ROOM = 96;
const MAX_BAR = 56;
const BAR_SHARE = 0.62;
const CORNER = 2;
const CATEGORY_CHAR_WIDTH = 7;
const CATEGORY_MIN_CHARS = 4;
const CATEGORY_LINES = 2;
const CATEGORY_TOP = 18;
const CATEGORY_LINE_HEIGHT = 14;
const VALUE_GAP = 6;
const VALUE_BELOW = 15;
const GRID_TICKS = 3;
const Y_TITLE_Y = -16;

type Row = { key: string; label: string; bar: WaterfallBar; text: string };

const signedText = (delta: number, format: (v: number) => string) =>
	delta < 0 ? `${MINUS_SIGN}${format(-delta)}` : `+${format(delta)}`;

const rowsOf = ({ start, steps, end, format }: Props): Row[] => {
	const bars = runningSteps(start, steps);
	const rows: Row[] = bars.map((bar, index) => {
		const step = steps[index - 1];
		return {
			key: step?.key ?? "start",
			label: step?.label ?? start.label,
			bar,
			text: step ? signedText(step.delta, format) : format(bar.to),
		};
	});
	if (end) {
		const to = finalLevel(bars);
		const bar: WaterfallBar = { from: 0, to, kind: "total" };
		rows.push({ key: "end", label: end.label, bar, text: format(to) });
	}
	return rows;
};

const fillClass = (kind: WaterfallBar["kind"], goodWhen: Direction) => {
	if (kind === "total") {
		return "ds-waterfall-total";
	}
	return kind === goodWhen ? "ds-waterfall-good" : "ds-waterfall-bad";
};

export const CategoryLabel = ({
	x,
	top,
	text,
	slot,
}: {
	x: number;
	top: number;
	text: string;
	slot: number;
}) => {
	const chars = Math.max(
		CATEGORY_MIN_CHARS,
		Math.floor(slot / CATEGORY_CHAR_WIDTH),
	);
	return (
		<text x={x} y={top + CATEGORY_TOP} textAnchor="middle">
			{wrapLabel(text, chars, CATEGORY_LINES).map((line, index) => (
				<tspan
					key={`${index}-${line}`}
					x={x}
					dy={index === 0 ? 0 : CATEGORY_LINE_HEIGHT}
				>
					{line}
				</tspan>
			))}
		</text>
	);
};

type BarGeometry = {
	slot: number;
	bar: number;
	crowded: boolean;
	left: (i: number) => number;
	y: (v: number) => number;
	plotHeight: number;
	count: number;
	goodWhen: Direction;
};

const BarRow = ({
	row: { label, bar: b, text },
	index: i,
	g,
}: {
	row: Row;
	index: number;
	g: BarGeometry;
}) => {
	const { slot, bar, crowded, left, y, plotHeight, count, goodWhen } = g;
	const top = y(Math.max(b.from, b.to));
	const bottom = y(Math.min(b.from, b.to));
	const below = (b.kind === "down" || b.to < 0) !== givesWay(i, crowded);
	return (
		<g>
			<title>{`${label}: ${text}`}</title>
			<rect
				className={fillClass(b.kind, goodWhen)}
				x={left(i)}
				y={top}
				width={bar}
				height={Math.max(1, bottom - top)}
				rx={CORNER}
			/>
			<text
				className="ds-em ds-waterfall-value"
				x={left(i) + bar / 2}
				y={below ? bottom + VALUE_BELOW : top - VALUE_GAP}
				textAnchor="middle"
			>
				{text}
			</text>
			<CategoryLabel
				x={left(i) + bar / 2}
				top={plotHeight}
				text={label}
				slot={slot}
			/>
			{i < count - 1 ? (
				<line
					className="ds-waterfall-link"
					x1={left(i) + bar}
					x2={left(i + 1)}
					y1={y(b.to)}
					y2={y(b.to)}
				/>
			) : null}
		</g>
	);
};

const Bars = ({
	rows,
	plot,
	y,
	goodWhen,
}: {
	rows: Row[];
	plot: Plot;
	y: (v: number) => number;
	goodWhen: Direction;
}) => {
	const slot = plot.inner.width / Math.max(1, rows.length);
	const bar = Math.min(MAX_BAR, slot * BAR_SHARE);
	const left = (i: number) => i * slot + (slot - bar) / 2;
	const crowded = !fitsSlot(
		rows.map((r) => r.text),
		slot,
	);
	const geometry = {
		slot,
		bar,
		crowded,
		left,
		y,
		plotHeight: plot.inner.height,
		count: rows.length,
		goodWhen,
	};
	return (
		<>
			{rows.map((row, i) => (
				<BarRow key={row.key} row={row} index={i} g={geometry} />
			))}
		</>
	);
};

export type Reference = { value: number; label: string };

// The room right of the plot a reference label needs, so it is named at the line's end instead of in a key
export const referenceRoom = (reference: Reference | undefined) =>
	reference
		? Math.min(
				REFERENCE_MAX_ROOM,
				reference.label.length * REFERENCE_CHAR_WIDTH + REFERENCE_GAP,
			)
		: 0;

export const ReferenceMark = ({
	reference,
	y,
	width,
}: {
	reference: Reference;
	y: (v: number) => number;
	width: number;
}) => (
	<>
		<RefLine y1={y(reference.value)} x2={width} tone="ink" />
		<text x={width + REFERENCE_GAP} y={y(reference.value)} dy="0.32em">
			{reference.label}
		</text>
	</>
);

const marginFor = (reference: Reference | undefined): Margin => ({
	...MARGIN,
	right: MARGIN.right + referenceRoom(reference),
});

// Changes to a running total: cap space now, then what expires, what is re-signed and what the rookies cost, ending at the projection. Increases and decreases take the better and worse colors, totals stay grey
export const Waterfall = (props: Props) => {
	const { yTitle, height, label, format, reference, goodWhen = "up" } = props;
	const rows = rowsOf(props);
	const dom = waterfallDomain(
		rows.map((row) => row.bar),
		reference?.value,
	);
	return (
		<Frame height={height} label={label} margin={marginFor(reference)}>
			{(plot) => {
				const y = linear(dom, [plot.inner.height, 0]);
				return (
					<>
						<text className="ds-label" x={-MARGIN.left} y={Y_TITLE_Y}>
							{yTitle}
						</text>
						<YGrid
							values={ticks(dom, GRID_TICKS)}
							y={y}
							width={plot.inner.width}
							format={format}
						/>
						<line
							className="ds-axis"
							y1={y(0)}
							y2={y(0)}
							x2={plot.inner.width}
						/>
						{reference ? (
							<ReferenceMark
								reference={reference}
								y={y}
								width={plot.inner.width}
							/>
						) : null}
						<Bars rows={rows} plot={plot} y={y} goodWhen={goodWhen} />
					</>
				);
			}}
		</Frame>
	);
};
