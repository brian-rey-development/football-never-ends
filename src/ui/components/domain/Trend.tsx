import { snapRange } from "@fne/kernel";
import { copy } from "../../copy.ts";
import { useState, type MouseEvent } from "react";
import { area, curveMonotoneX, line } from "d3-shape";
import { GRADE_STEP, rangeLabel } from "@fne/football";
import {
	Frame,
	ChartTooltip,
	XAxis,
	YGrid,
	type Plot,
	type ChartTip,
	type Domain,
	Text,
	linear,
	ticks,
} from "@fne/ui";

export type TrendPoint = {
	x: number;
	est: number;
	lo: number;
	hi: number;
	label: string;
};

type BandPoint = { x: number; lo: number; mid: number; hi: number };

type Props = {
	points: TrendPoint[];
	band?: BandPoint[];
	yDom: Domain;
	xLabel?: (x: number) => string;
	xTitle: string;
	yTitle: string;
	bandTip?: (band: BandPoint) => string;
	height: number;
	label: string;
};

const MARGIN = { top: 32, right: 56, bottom: 28, left: 36 };

const RANGE_WIDTH = 14;
const LABEL_GAP = 8;
const NOW_LABEL_Y = -14;
const MIN_LABEL_SPACING = 34;
const HALF_STEP = 0.5;

// Half a step of room on each side keeps the first and last range whole
const xDomain = (xs: number[]): Domain => [
	Math.min(...xs) - HALF_STEP,
	Math.max(...xs) + HALF_STEP,
];

// Every whole step across the domain, thinned to the width so labels never crowd
const xTicks = ([lo, hi]: Domain, width: number) => {
	const first = Math.ceil(lo);
	const fit = Math.max(1, Math.floor(width / MIN_LABEL_SPACING));
	const step = Math.ceil((hi - lo) / fit);
	return Array.from(
		{ length: Math.floor((hi - first) / step) + 1 },
		(_, i) => first + i * step,
	);
};

const LeagueBand = ({
	band,
	x,
	y,
}: {
	band: BandPoint[];
	x: (v: number) => number;
	y: (v: number) => number;
}) => {
	const fill = area<BandPoint>()
		.x((b) => x(b.x))
		.y0((b) => y(b.lo))
		.y1((b) => y(b.hi))
		.curve(curveMonotoneX);
	const mid = line<BandPoint>()
		.x((b) => x(b.x))
		.y((b) => y(b.mid))
		.curve(curveMonotoneX);
	return (
		<g>
			<path d={fill(band) ?? undefined} fill="var(--surface-strong)" />
			<path className="ds-ref" d={mid(band) ?? undefined} />
		</g>
	);
};

const rounded = (points: TrendPoint[]) =>
	points.map((p) => {
		const [lo, hi] = snapRange(p, GRADE_STEP);
		return { ...p, lo, hi };
	});

// Ranges only: a midpoint line or dot would read as a precise rating the scouts do not have
const Series = ({
	points,
	x,
	y,
}: {
	points: TrendPoint[];
	x: (v: number) => number;
	y: (v: number) => number;
}) => {
	const bands = rounded(points);
	const range = area<TrendPoint>()
		.x((p) => x(p.x))
		.y0((p) => y(p.lo))
		.y1((p) => y(p.hi))
		.curve(curveMonotoneX);
	const last = bands.at(-1);
	return (
		<g>
			<path
				d={range(bands) ?? undefined}
				fill="var(--range-band)"
				opacity={0.6}
			/>
			{bands.map((p) => (
				<rect
					key={p.x}
					x={x(p.x) - RANGE_WIDTH / 2}
					y={y(p.hi)}
					width={RANGE_WIDTH}
					height={Math.max(0, y(p.lo) - y(p.hi))}
					rx={2}
					fill="var(--range-edge)"
					opacity={0.75}
				/>
			))}
			{last ? (
				<text
					className="ds-em"
					x={x(last.x) + RANGE_WIDTH / 2 + LABEL_GAP}
					y={y((last.lo + last.hi) / 2)}
					dominantBaseline="middle"
				>
					{rangeLabel(last)}
				</text>
			) : null}
		</g>
	);
};

const NowMarker = ({ at, height }: { at: number; height: number }) => (
	<g className="ds-now">
		<line x1={at} x2={at} y1={0} y2={height} />
		<text x={at} y={NOW_LABEL_Y} textAnchor="middle">
			{copy.viz.trend.now}
		</text>
	</g>
);

const nearest = (points: TrendPoint[], x: (v: number) => number, px: number) =>
	points.reduce(
		(best, p) => (Math.abs(x(p.x) - px) < Math.abs(x(best.x) - px) ? p : best),
		points[0]!,
	);

const tipFor = (
	p: TrendPoint,
	{ band, bandTip }: Pick<Props, "band" | "bandTip">,
) => {
	const league = band?.find((b) => b.x === p.x);
	return (
		<>
			<b>{p.label}</b>
			{rangeLabel(p)}
			{league && bandTip ? (
				<Text tone="muted" as="div">
					{bandTip(league)}
				</Text>
			) : null}
		</>
	);
};

// What the vertical scale measures, over its first label, since a bare 30 to 70 names nothing
const YTitle = ({ children }: { children: string }) => (
	<text x={-MARGIN.left} y={NOW_LABEL_Y}>
		{children}
	</text>
);

export const Trend = ({
	points,
	band,
	yDom,
	xLabel = String,
	xTitle,
	yTitle,
	bandTip,
	height,
	label,
}: Props) => {
	const [tip, setTip] = useState<ChartTip>();
	const xs = points.map((p) => p.x);
	const dom = xDomain([...xs, ...(band ?? []).map((b) => b.x)]);
	const now = xs.at(-1);
	return (
		<Frame
			height={height}
			label={label}
			margin={MARGIN}
			overlay={<ChartTooltip tip={tip} />}
		>
			{(plot: Plot) => {
				const x = linear(dom, [0, plot.inner.width]);
				const y = linear(yDom, [plot.inner.height, 0]);
				const ticksX = xTicks(dom, plot.inner.width);
				const onMove = (event: MouseEvent<SVGRectElement>) => {
					const p = nearest(points, x, event.nativeEvent.offsetX - MARGIN.left);
					setTip({
						left: x(p.x) + MARGIN.left,
						top: y(p.hi) + MARGIN.top,
						content: tipFor(p, { band, bandTip }),
					});
				};
				return (
					<>
						<YGrid
							values={ticks(yDom, 4)}
							y={y}
							width={plot.inner.width}
							format={String}
						/>
						<YTitle>{yTitle}</YTitle>
						<XAxis
							values={ticksX}
							x={x}
							height={plot.inner.height}
							width={plot.inner.width}
							format={(v) =>
								v === ticksX[0] ? `${xTitle} ${xLabel(v)}` : xLabel(v)
							}
						/>
						{band && band.length > 1 ? (
							<LeagueBand band={band} x={x} y={y} />
						) : null}
						{now !== undefined ? (
							<NowMarker at={x(now)} height={plot.inner.height} />
						) : null}
						<Series points={points} x={x} y={y} />
						<rect
							width={plot.inner.width}
							height={plot.inner.height}
							fill="transparent"
							onMouseMove={onMove}
							onMouseLeave={() => setTip(undefined)}
						/>
					</>
				);
			}}
		</Frame>
	);
};
