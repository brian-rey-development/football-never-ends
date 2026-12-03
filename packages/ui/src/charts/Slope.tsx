import clsx from "clsx";
import { useState } from "react";
import { linear } from "./scale.ts";
import { Frame, type Margin, type Plot } from "./Chart.tsx";
import { slopeDomain, spreadLabels } from "./slopeMath.ts";
import type { Domain } from "./scale.ts";

export type SlopeItem = {
	id: string | number;
	label: string;
	before: number;
	after: number;
	subject?: boolean;
};

type Props = {
	items: readonly SlopeItem[];
	beforeTitle: string;
	afterTitle: string;
	format: (v: number) => string;
	height: number;
	label: string;
	lowerIsBetter?: boolean;
	domain?: Domain;
};

const LABEL_ROOM = 132;
const MARGIN: Margin = {
	top: 34,
	right: LABEL_ROOM,
	bottom: 14,
	left: LABEL_ROOM,
};
const TITLE_Y = -20;
const LABEL_OFFSET = 10;
const VALUE_GAP = 6;
const LABEL_HEIGHT = 16;
const DOT_RADIUS = 3;
const HIT_WIDTH = 12;

const drawOrder = (items: readonly SlopeItem[]) => [
	...items.filter((item) => !item.subject),
	...items.filter((item) => item.subject),
];

const EndLabel = ({
	x,
	y,
	side,
	item,
	text,
	hot,
}: {
	x: number;
	y: number;
	side: "before" | "after";
	item: SlopeItem;
	text: string;
	hot: boolean;
}) => {
	const left = side === "before";
	const name = <tspan className="ds-slope-name">{item.label}</tspan>;
	const value = (
		<tspan className="ds-slope-value" dx={left ? VALUE_GAP : 0}>
			{text}
		</tspan>
	);
	return (
		<text
			className={clsx(
				"ds-slope-label",
				item.subject && "ds-slope-subject",
				hot && "ds-slope-hot",
			)}
			x={x + (left ? -LABEL_OFFSET : LABEL_OFFSET)}
			y={y}
			dy="0.32em"
			textAnchor={left ? "end" : "start"}
		>
			{left ? (
				<>
					{name}
					{value}
				</>
			) : (
				<>
					{value}
					<tspan dx={VALUE_GAP}>{item.label}</tspan>
				</>
			)}
		</text>
	);
};

const Line = ({
	item,
	y,
	width,
	className,
}: {
	item: SlopeItem;
	y: (v: number) => number;
	width: number;
	className: string;
}) => (
	<g className={className}>
		<line x1={0} y1={y(item.before)} x2={width} y2={y(item.after)} />
		<circle cx={0} cy={y(item.before)} r={DOT_RADIUS} />
		<circle cx={width} cy={y(item.after)} r={DOT_RADIUS} />
	</g>
);

type SlopePlotProps = Pick<
	Props,
	"items" | "beforeTitle" | "afterTitle" | "format"
> & {
	plot: Plot;
	dom: Domain;
	lowerIsBetter: boolean;
	hotId: SlopeItem["id"] | undefined;
	setHotId: (id: SlopeItem["id"] | undefined) => void;
};

const SlopeFrame = ({
	width,
	height,
	beforeTitle,
	afterTitle,
}: {
	width: number;
	height: number;
} & Pick<Props, "beforeTitle" | "afterTitle">) => (
	<>
		<text className="ds-label" x={0} y={TITLE_Y} textAnchor="end">
			{beforeTitle}
		</text>
		<text className="ds-label" x={width} y={TITLE_Y} textAnchor="start">
			{afterTitle}
		</text>
		<line className="ds-axis" x1={0} x2={0} y1={0} y2={height} />
		<line className="ds-axis" x1={width} x2={width} y1={0} y2={height} />
	</>
);

type LinesLayerProps = {
	items: readonly SlopeItem[];
	hot: SlopeItem | undefined;
	y: (v: number) => number;
	width: number;
};

const LinesLayer = ({ items, hot, y, width }: LinesLayerProps) => (
	<>
		{drawOrder(items).map((item) => (
			<Line
				key={item.id}
				item={item}
				y={y}
				width={width}
				className={clsx(
					"ds-slope-line",
					item.subject && "ds-slope-line-subject",
				)}
			/>
		))}
		{hot ? (
			<Line
				item={hot}
				y={y}
				width={width}
				className={clsx(
					"ds-slope-line ds-slope-line-hot",
					hot.subject && "ds-slope-line-subject",
				)}
			/>
		) : null}
	</>
);

type EndLabelsProps = {
	items: readonly SlopeItem[];
	left: number[];
	right: number[];
	width: number;
	hotId: SlopeItem["id"] | undefined;
	format: Props["format"];
};

const EndLabels = ({
	items,
	left,
	right,
	width,
	hotId,
	format,
}: EndLabelsProps) =>
	items.map((item, i) => {
		const active = item.id === hotId;
		return (
			<g key={item.id}>
				<EndLabel
					x={0}
					y={left[i]!}
					side="before"
					item={item}
					text={format(item.before)}
					hot={active}
				/>
				<EndLabel
					x={width}
					y={right[i]!}
					side="after"
					item={item}
					text={format(item.after)}
					hot={active}
				/>
			</g>
		);
	});

type HitLinesProps = {
	items: readonly SlopeItem[];
	y: (v: number) => number;
	width: number;
	setHotId: SlopePlotProps["setHotId"];
};

const HitLines = ({ items, y, width, setHotId }: HitLinesProps) =>
	items.map((item) => (
		<line
			key={item.id}
			className="ds-slope-hit"
			x1={0}
			y1={y(item.before)}
			x2={width}
			y2={y(item.after)}
			strokeWidth={HIT_WIDTH}
			onMouseEnter={() => setHotId(item.id)}
			onMouseLeave={() => setHotId(undefined)}
		/>
	));

const SlopePlot = ({
	plot,
	items,
	dom,
	lowerIsBetter,
	hotId,
	setHotId,
	beforeTitle,
	afterTitle,
	format,
}: SlopePlotProps) => {
	const { width, height: h } = plot.inner;
	const y = linear(dom, lowerIsBetter ? [0, h] : [h, 0]);
	const left = spreadLabels(
		items.map((i) => y(i.before)),
		LABEL_HEIGHT,
		0,
		h,
	);
	const right = spreadLabels(
		items.map((i) => y(i.after)),
		LABEL_HEIGHT,
		0,
		h,
	);
	const hot = items.find((item) => item.id === hotId);
	return (
		<>
			<SlopeFrame
				width={width}
				height={h}
				beforeTitle={beforeTitle}
				afterTitle={afterTitle}
			/>
			<LinesLayer items={items} hot={hot} y={y} width={width} />
			<EndLabels
				items={items}
				left={left}
				right={right}
				width={width}
				hotId={hotId}
				format={format}
			/>
			<HitLines items={items} y={y} width={width} setHotId={setHotId} />
		</>
	);
};

// Change between two states for a handful of items, such as a power rank in preseason and now. Every item has a printed value at both ends, the subject is accent and drawn last, and labels are pushed apart so none overlap
export const Slope = ({
	items,
	beforeTitle,
	afterTitle,
	format,
	height,
	label,
	lowerIsBetter = false,
	domain,
}: Props) => {
	const [hotId, setHotId] = useState<SlopeItem["id"]>();
	const dom = slopeDomain(
		items.flatMap((item) => [item.before, item.after]),
		domain,
	);
	return (
		<Frame height={height} label={label} margin={MARGIN}>
			{(plot) => (
				<SlopePlot
					plot={plot}
					items={items}
					dom={dom}
					lowerIsBetter={lowerIsBetter}
					hotId={hotId}
					setHotId={setHotId}
					beforeTitle={beforeTitle}
					afterTitle={afterTitle}
					format={format}
				/>
			)}
		</Frame>
	);
};
