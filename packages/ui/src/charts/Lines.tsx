import { labelRowOf, labelSlotOf } from "./Columns.tsx";
import clsx from "clsx";
import { useState, type ReactNode } from "react";
import {
	ChartTooltip,
	Frame,
	RefLine,
	YGrid,
	padDomain,
	type ChartTip,
	type Margin,
	type Plot,
	type RefTone,
} from "./Chart.tsx";
import { Key, KeyItem } from "./Key.tsx";
import { linear, niceDomain, ticks, type Domain } from "./scale.ts";

export type LineTone = "accent" | "ink" | "muted";

export type LineSeries = {
	key: string;
	label: string;
	tone: LineTone;
	// A dashed stroke tells apart two series that share a tone, such as two grey components beside an accent total
	dashed?: boolean;
	// A missing value leaves a gap, such as a week the player did not play
	values: (number | undefined)[];
};

export type LineX = {
	key: string | number;
	label: string;
	sub?: string;
	subClass?: string;
};

export type LineReference = {
	value: number;
	label: string;
	tone?: RefTone;
};

export type MarkerShape = "diamond" | "ring" | "square";
// A season worth naming, drawn as a symbol on the line and named once in the key under the chart, so labels never pile up on the axis
export type LineMarker = {
	index: number;
	label: string;
	shape: MarkerShape;
	series?: string;
};

type Props = {
	x: LineX[];
	series: LineSeries[];
	format: (v: number) => string;
	height: number;
	label: string;
	tip: (i: number) => ReactNode;
	onPick?: (i: number) => void;
	// With several comparable series, such as players, one is drawn in the accent and the others recede. Hovering or selecting a name brings its line forward
	focusable?: boolean;
	xTitle?: string;
	yTitle?: string;
	// Dashed horizontal lines such as the league average or .500, labeled at the right end of the plot and kept inside the y domain
	references?: readonly LineReference[];
	// Events on the x axis, such as a title or a coaching change, drawn as a tick with its name under the step labels
	markers?: readonly LineMarker[];
	// Off for measures whose movement matters more than their distance from zero, such as points per game across seasons
	includeZero?: boolean;
	// Grow to the height the panel has left, as beside a taller panel in the same row
	fill?: boolean;
};

const MARGIN: Margin = { top: 16, right: 120, bottom: 44, left: 48 };
const Y_TITLE_ROOM = 20;
const X_TITLE_ROOM = 20;
const Y_TITLE_INSET = 12;
const X_TITLE_GAP = 12;
const REF_LABEL_INSET = 4;
const REF_LABEL_LIFT = 5;
const DOMAIN_PAD = 0.06;
const R = 3;
const LABEL_GAP = 10;
const X_LABEL_Y = 18;
const SUB_LABEL_Y = 34;
const LABEL_MIN_GAP = 14;

const SERIES_CLASS: Record<LineTone, string> = {
	accent: "ds-series",
	ink: "ds-series ds-series-ink",
	muted: "ds-series ds-series-muted",
};

const DOT_CLASS: Record<LineTone, string> = {
	accent: "ds-series-dot",
	ink: "ds-series-dot ds-series-dot-ink",
	muted: "ds-series-dot ds-series-dot-muted",
};

// The stroke of one series in a plot, in the accent or receding into grey, for a chart drawn from the frame and axes
export const SeriesPath = ({
	d,
	tone = "accent",
	dashed,
}: {
	d: string;
	tone?: LineTone;
	dashed?: boolean;
}) => (
	<path
		className={clsx(SERIES_CLASS[tone], dashed && "ds-lines-dashed")}
		d={d}
	/>
);

// A point of a series, ringed in the surface color so it reads over the stroke
export const SeriesDot = ({
	cx,
	cy,
	r = R,
	tone = "accent",
}: {
	cx: number;
	cy: number;
	r?: number;
	tone?: LineTone;
}) => <circle className={DOT_CLASS[tone]} cx={cx} cy={cy} r={r} />;

const pathOf = (
	values: (number | undefined)[],
	x: (i: number) => number,
	y: (v: number) => number,
) =>
	values
		.map((v, i) =>
			v === undefined
				? ""
				: `${values[i - 1] === undefined ? "M" : "L"}${x(i)},${y(v)}`,
		)
		.join("");

// The focused series is drawn last, so it sits over the ones that recede
const focusOrder = (series: LineSeries[], focus: string | undefined) =>
	series
		.map((s) => ({
			...s,
			tone: s.key === focus ? ("accent" as const) : ("muted" as const),
		}))
		.toSorted((a, b) => Number(a.key === focus) - Number(b.key === focus));

const marginFor = (titles: { y: boolean; x: boolean }): Margin => ({
	...MARGIN,
	left: MARGIN.left + (titles.y ? Y_TITLE_ROOM : 0),
	bottom: MARGIN.bottom + (titles.x ? X_TITLE_ROOM : 0),
});

const lastIndex = (values: (number | undefined)[]) =>
	values.findLastIndex((v) => v !== undefined);

// End labels sit beside the last point, pushed apart when the lines finish close together
const endLabelYs = (ends: number[]) => {
	const order = ends.map((y, i) => ({ y, i })).toSorted((a, b) => a.y - b.y);
	const placed: number[] = [];
	for (const { y } of order) {
		const last = placed.at(-1);
		placed.push(
			last !== undefined && y - last < LABEL_MIN_GAP ? last + LABEL_MIN_GAP : y,
		);
	}
	return ends.map((_, i) => placed[order.findIndex((o) => o.i === i)]!);
};

const XLabels = ({
	xs,
	x,
	plot,
}: {
	xs: LineX[];
	x: (i: number) => number;
	plot: Plot;
}) => {
	const slot = plot.inner.width / Math.max(1, xs.length - 1);
	const minSlot = labelSlotOf(xs.map((item) => item.label));
	return (
		<g transform={`translate(0,${plot.inner.height})`}>
			<line className="ds-axis" x2={plot.inner.width} />
			{xs.map((item, i) =>
				labelRowOf(i, slot, 1, minSlot) === undefined ? null : (
					<g key={item.key}>
						<text
							className="ds-tick"
							x={x(i)}
							y={X_LABEL_Y}
							textAnchor="middle"
						>
							{item.label}
						</text>
						{item.sub ? (
							<text
								className={item.subClass}
								x={x(i)}
								y={SUB_LABEL_Y}
								textAnchor="middle"
							>
								{item.sub}
							</text>
						) : null}
					</g>
				),
			)}
		</g>
	);
};

const AxisTitles = ({
	plot,
	xTitle,
	yTitle,
}: {
	plot: Plot;
	xTitle: string | undefined;
	yTitle: string | undefined;
}) => (
	<>
		{yTitle === undefined ? null : (
			<text
				className="ds-label"
				transform={`translate(${Y_TITLE_INSET - plot.margin.left},${plot.inner.height / 2}) rotate(-90)`}
				textAnchor="middle"
			>
				{yTitle}
			</text>
		)}
		{xTitle === undefined ? null : (
			<text
				className="ds-label"
				x={plot.inner.width / 2}
				y={plot.inner.height + MARGIN.bottom + X_TITLE_GAP}
				textAnchor="middle"
			>
				{xTitle}
			</text>
		)}
	</>
);

const ReferenceLines = ({
	references,
	y,
	width,
}: {
	references: readonly LineReference[];
	y: (v: number) => number;
	width: number;
}) => (
	<g>
		{references.map((ref) => (
			<g key={ref.label}>
				<RefLine y1={y(ref.value)} x2={width} tone={ref.tone} />
				<text
					className={clsx(
						"ds-lines-ref-label",
						ref.tone === "ink" && "ds-lines-ref-label-ink",
					)}
					x={REF_LABEL_INSET}
					y={y(ref.value) - REF_LABEL_LIFT}
					textAnchor="start"
				>
					{ref.label}
				</text>
			</g>
		))}
	</g>
);

const MARKER_HALF = 6;

const MarkerSymbol = ({
	shape,
	cx,
	cy,
}: {
	shape: MarkerShape;
	cx: number;
	cy: number;
}) => {
	if (shape === "ring") {
		return (
			<circle
				className="ds-lines-marker-ring"
				cx={cx}
				cy={cy}
				r={MARKER_HALF - 1}
			/>
		);
	}
	const side = MARKER_HALF * 2 - 2;
	return (
		<rect
			className="ds-lines-marker"
			x={cx - side / 2}
			y={cy - side / 2}
			width={side}
			height={side}
			transform={shape === "diamond" ? `rotate(45 ${cx} ${cy})` : undefined}
		/>
	);
};

type MarkerSymbolsProps = {
	markers: readonly LineMarker[];
	series: LineSeries[];
	x: (i: number) => number;
	y: (v: number) => number;
};

const MarkerSymbols = ({ markers, series, x, y }: MarkerSymbolsProps) => (
	<g>
		{markers.map((m) => {
			const line = series.find((s) => s.key === m.series) ?? series[0];
			const value = line?.values[m.index];
			return value === undefined ? null : (
				<g key={`${m.index}-${m.label}`}>
					<title>{m.label}</title>
					<MarkerSymbol shape={m.shape} cx={x(m.index)} cy={y(value)} />
				</g>
			);
		})}
	</g>
);

const SHAPE_SWATCH = {
	diamond: "diamond",
	ring: "ring",
	square: "square",
} as const;

const MarkerKey = ({ markers }: { markers: readonly LineMarker[] }) => {
	const kinds = [
		...new Map(markers.map((m) => [`${m.shape}-${m.label}`, m])).values(),
	];
	return kinds.length === 0 ? null : (
		<Key>
			{kinds.map((m) => (
				<KeyItem
					key={`${m.shape}-${m.label}`}
					kind={SHAPE_SWATCH[m.shape]}
					color="var(--ink)"
				>
					{m.label}
				</KeyItem>
			))}
		</Key>
	);
};

const Series = ({
	series,
	x,
	y,
	labelY,
	xsLast,
	onFocus,
}: {
	series: LineSeries;
	x: (i: number) => number;
	y: (v: number) => number;
	labelY: number;
	xsLast: number;
	onFocus: (() => void) | undefined;
}) => (
	<g>
		<SeriesPath
			d={pathOf(series.values, x, y)}
			tone={series.tone}
			dashed={series.dashed}
		/>
		{series.values.map((v, i) =>
			v === undefined ? null : (
				<SeriesDot key={i} cx={x(i)} cy={y(v)} tone={series.tone} />
			),
		)}
		<text
			className={clsx(
				series.tone === "accent" ? "ds-em ds-em-accent" : "ds-label",
				onFocus && "ds-pickable",
			)}
			onMouseEnter={onFocus}
			onClick={onFocus}
			x={x(xsLast) + LABEL_GAP}
			y={labelY}
			dy="0.32em"
		>
			{series.label}
		</text>
	</g>
);

type StepHitboxesProps = {
	xs: LineX[];
	x: (i: number) => number;
	step: number;
	height: number;
	hit: Pick<LinesPlotProps, "tip" | "onPick" | "marginLeft" | "setHover">;
};

const StepHitboxes = ({
	xs,
	x,
	step,
	height,
	hit: { tip, onPick, marginLeft, setHover },
}: StepHitboxesProps) =>
	xs.map((item, i) => (
		<rect
			key={item.key}
			x={x(i) - step / 2}
			width={Math.max(step, 1)}
			height={height}
			fill="transparent"
			className={onPick ? "ds-pickable" : undefined}
			onMouseEnter={() =>
				setHover({
					left: x(i) + marginLeft,
					top: MARGIN.top,
					content: tip(i),
				})
			}
			onMouseLeave={() => setHover(undefined)}
			onClick={onPick ? () => onPick(i) : undefined}
		/>
	));

type LinesBackdropProps = {
	plot: Plot;
	xs: LineX[];
	x: (i: number) => number;
	y: (v: number) => number;
	dom: Domain;
	view: Pick<Props, "format" | "xTitle" | "yTitle" | "references">;
};

const LinesBackdrop = ({
	plot,
	xs,
	x,
	y,
	dom,
	view: { format, xTitle, yTitle, references = [] },
}: LinesBackdropProps) => (
	<>
		<YGrid
			values={ticks(dom, 5)}
			y={y}
			width={plot.inner.width}
			format={format}
		/>
		<line className="ds-axis" x2={plot.inner.width} y1={y(0)} y2={y(0)} />
		<XLabels xs={xs} x={x} plot={plot} />
		<AxisTitles plot={plot} xTitle={xTitle} yTitle={yTitle} />
		<ReferenceLines references={references} y={y} width={plot.inner.width} />
	</>
);

const SeriesLayer = ({
	shown,
	x,
	y,
	xsLast,
	setFocus,
}: {
	shown: LineSeries[];
	x: (i: number) => number;
	y: (v: number) => number;
	xsLast: number;
	setFocus: ((key: string) => void) | undefined;
}) => {
	const ends = endLabelYs(
		shown.map((s) => y(s.values[lastIndex(s.values)] ?? 0)),
	);
	return shown.map((s, i) => (
		<Series
			key={s.key}
			series={s}
			x={x}
			y={y}
			labelY={ends[i]!}
			xsLast={xsLast}
			onFocus={setFocus ? () => setFocus(s.key) : undefined}
		/>
	));
};

type LinesPlotProps = Omit<
	Props,
	"series" | "height" | "label" | "fill" | "includeZero"
> & {
	plot: Plot;
	shown: LineSeries[];
	dom: Domain;
	marginLeft: number;
	setHover: (tip: ChartTip | undefined) => void;
	setFocus: (key: string) => void;
};

const LinesPlot = (props: LinesPlotProps) => {
	const { plot, x: xs, shown, dom, focusable, markers = [], setFocus } = props;
	const step = xs.length > 1 ? plot.inner.width / (xs.length - 1) : 0;
	const x = (i: number) => i * step;
	const y = linear(dom, [plot.inner.height, 0]);
	return (
		<>
			<LinesBackdrop plot={plot} xs={xs} x={x} y={y} dom={dom} view={props} />
			<SeriesLayer
				shown={shown}
				x={x}
				y={y}
				xsLast={xs.length - 1}
				setFocus={focusable ? setFocus : undefined}
			/>
			<MarkerSymbols markers={markers} series={shown} x={x} y={y} />
			<StepHitboxes
				xs={xs}
				x={x}
				step={step}
				height={plot.inner.height}
				hit={props}
			/>
		</>
	);
};

const buildDomain = (
	includeZero: boolean,
	values: number[],
	references: readonly LineReference[],
) =>
	padDomain(
		niceDomain([
			...(includeZero ? [0] : []),
			...values,
			...references.map((r) => r.value),
		]),
		DOMAIN_PAD,
	);

// Several series over the same ordered steps, such as weeks. Hovering a step shows all its values, and a click picks it
export const Lines = (props: Props) => {
	const {
		series,
		height,
		label,
		focusable,
		xTitle,
		yTitle,
		references = [],
		markers = [],
		includeZero = true,
		fill,
	} = props;
	const [hover, setHover] = useState<ChartTip>();
	const [focus, setFocus] = useState(series[0]?.key);
	const shown = focusable ? focusOrder(series, focus) : series;
	const values = series.flatMap((s) => s.values).filter((v) => v !== undefined);
	const dom = buildDomain(includeZero, values, references);
	const margin = marginFor({
		y: yTitle !== undefined,
		x: xTitle !== undefined,
	});
	return (
		<>
			<Frame
				height={height}
				fill={fill}
				label={label}
				margin={margin}
				overlay={<ChartTooltip tip={hover} />}
			>
				{(plot) => (
					<LinesPlot
						{...props}
						plot={plot}
						shown={shown}
						dom={dom}
						marginLeft={margin.left}
						setHover={setHover}
						setFocus={setFocus}
					/>
				)}
			</Frame>
			<MarkerKey markers={markers} />
		</>
	);
};
