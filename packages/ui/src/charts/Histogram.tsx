import { clamp } from "@fne/kernel";
import { useState } from "react";
import { linear, niceDomain, ticks } from "./scale.ts";
import type { Domain } from "./scale.ts";
import {
	ChartTooltip,
	Frame,
	RefLine,
	XAxis,
	XTitle,
	YGrid,
	type ChartTip,
	type Plot,
} from "./Chart.tsx";
import {
	binCount,
	histogram,
	labelPlaces,
	type LabelPlace,
	type Anchor,
	type Bin,
} from "./histogramMath.ts";

export type HistogramMark = { value: number; label: string };

type Props = {
	values: readonly number[];
	bins?: number;
	domain?: Domain;
	subject?: HistogramMark;
	reference?: HistogramMark;
	xTitle: string;
	yTitle: string;
	format: (value: number) => string;
	height: number;
	label: string;
};

const MARGIN = { top: 40, right: 12, bottom: 50, left: 40 };
const X_TICKS = 5;
const Y_TICKS = 3;
const BAR_GAP = 1;
const LABEL_OFFSET = 5;
const LABEL_BASELINE = -8;
const LABEL_ROW = 14;
const LINE_TOP = -16;
const TITLE_Y = -28;
const LABEL_CLEARANCE = 120;
const LABEL_DX: Record<Anchor, number> = {
	start: LABEL_OFFSET,
	end: -LABEL_OFFSET,
};

const MarkLabel = ({
	x,
	place: { anchor, row },
	text,
	strong,
}: {
	x: number;
	place: LabelPlace;
	text: string;
	strong?: boolean;
}) => (
	<text
		className={strong ? "ds-em-accent ds-em" : undefined}
		x={x + LABEL_DX[anchor]}
		y={LABEL_BASELINE - row * LABEL_ROW}
		textAnchor={anchor}
	>
		{text}
	</text>
);

type MarkProps = {
	x: number;
	place: LabelPlace;
	mark: HistogramMark;
	plotHeight: number;
};

const ReferenceMark = ({ x, place, mark, plotHeight }: MarkProps) => (
	<>
		<RefLine
			x1={x}
			y1={LINE_TOP - place.row * LABEL_ROW}
			y2={plotHeight}
			tone="ink"
		/>
		<MarkLabel x={x} place={place} text={mark.label} />
	</>
);

const SubjectMark = ({ x, place, mark, plotHeight }: MarkProps) => (
	<>
		<line
			className="ds-subject-line"
			x1={x}
			x2={x}
			y1={LINE_TOP}
			y2={plotHeight}
		/>
		<MarkLabel x={x} place={place} text={mark.label} strong />
	</>
);

const Marks = ({
	plot,
	x,
	subject,
	reference,
}: {
	plot: Plot;
	x: (v: number) => number;
	subject: HistogramMark | undefined;
	reference: HistogramMark | undefined;
}) => {
	const sx = subject ? x(subject.value) : undefined;
	const rx = reference ? x(reference.value) : undefined;
	const places = labelPlaces(
		sx ?? rx ?? 0,
		sx === undefined ? undefined : rx,
		plot.inner.width,
		LABEL_CLEARANCE,
	);
	const plotHeight = plot.inner.height;
	return (
		<>
			{reference && rx !== undefined ? (
				<ReferenceMark
					x={rx}
					place={places.reference}
					mark={reference}
					plotHeight={plotHeight}
				/>
			) : null}
			{subject && sx !== undefined ? (
				<SubjectMark
					x={sx}
					place={places.subject}
					mark={subject}
					plotHeight={plotHeight}
				/>
			) : null}
		</>
	);
};

const tipOf = (
	bin: Bin,
	x: (v: number) => number,
	y: (v: number) => number,
	props: Pick<Props, "format" | "yTitle">,
): ChartTip => ({
	left: (x(bin.x0) + x(bin.x1)) / 2 + MARGIN.left,
	top: y(bin.count) + MARGIN.top,
	content: (
		<>
			<b>{`${props.format(bin.x0)}–${props.format(bin.x1)}`}</b>
			{`${bin.count} ${props.yTitle}`}
		</>
	),
});

type BinBarsProps = {
	bins: Bin[];
	x: (v: number) => number;
	y: (v: number) => number;
	plotHeight: number;
	tipProps: Pick<Props, "format" | "yTitle">;
	setTip: (tip: ChartTip | undefined) => void;
};

const BinBars = ({ bins, x, y, plotHeight, tipProps, setTip }: BinBarsProps) =>
	bins.map((bin) => (
		<g
			key={bin.x0}
			onMouseEnter={() => setTip(tipOf(bin, x, y, tipProps))}
			onMouseLeave={() => setTip(undefined)}
		>
			<rect
				x={x(bin.x0)}
				width={x(bin.x1) - x(bin.x0)}
				height={plotHeight}
				fill="transparent"
			/>
			<rect
				className="ds-hist-bar"
				x={x(bin.x0) + BAR_GAP / 2}
				y={y(bin.count)}
				width={Math.max(0, x(bin.x1) - x(bin.x0) - BAR_GAP)}
				height={plotHeight - y(bin.count)}
			/>
		</g>
	));

type HistogramPlotProps = Pick<
	Props,
	"subject" | "reference" | "xTitle" | "yTitle" | "format"
> & {
	plot: Plot;
	bins: Bin[];
	dom: Domain;
	yDom: Domain;
	setTip: (tip: ChartTip | undefined) => void;
};

const HistogramPlot = ({
	plot,
	bins,
	dom,
	yDom,
	subject,
	reference,
	xTitle,
	yTitle,
	format,
	setTip,
}: HistogramPlotProps) => {
	const x = linear(dom, [0, plot.inner.width]);
	const y = linear(yDom, [plot.inner.height, 0]);
	const clampX = (v: number) => x(clamp(v, dom[0], dom[1]));
	return (
		<>
			<text className="ds-label" x={-MARGIN.left} y={TITLE_Y}>
				{yTitle}
			</text>
			<YGrid
				values={ticks(yDom, Y_TICKS)}
				y={y}
				width={plot.inner.width}
				format={String}
			/>
			<BinBars
				bins={bins}
				x={x}
				y={y}
				plotHeight={plot.inner.height}
				tipProps={{ format, yTitle }}
				setTip={setTip}
			/>
			<XAxis
				values={ticks(dom, X_TICKS)}
				x={x}
				height={plot.inner.height}
				width={plot.inner.width}
				format={format}
			/>
			<Marks plot={plot} x={clampX} subject={subject} reference={reference} />
			<XTitle plot={plot} text={xTitle} />
		</>
	);
};

// Where one value stands in a population: draft class ability, salary market, a league stat. Grey bars show the crowd, the accent line is the subject, the dashed line a comparison such as the median
export const Histogram = (props: Props) => {
	const { values, subject, reference, xTitle, yTitle, format, height, label } =
		props;
	const [tip, setTip] = useState<ChartTip>();
	const finite = values.filter(Number.isFinite);
	const dom =
		props.domain ?? niceDomain(finite.length ? finite : [0, 1], X_TICKS);
	const bins = histogram(finite, props.bins ?? binCount(finite), dom);
	const yDom = niceDomain(
		[0, Math.max(1, ...bins.map((b) => b.count))],
		Y_TICKS,
	);
	return (
		<Frame
			height={height}
			label={label}
			margin={MARGIN}
			overlay={<ChartTooltip tip={tip} />}
		>
			{(plot) => (
				<HistogramPlot
					plot={plot}
					bins={bins}
					dom={dom}
					yDom={yDom}
					subject={subject}
					reference={reference}
					xTitle={xTitle}
					yTitle={yTitle}
					format={format}
					setTip={setTip}
				/>
			)}
		</Frame>
	);
};
