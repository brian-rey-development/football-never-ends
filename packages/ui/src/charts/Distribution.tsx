import { fill, uiStrings } from "../host.ts";
import { populationSd } from "@fne/kernel";
import { area, curveBasis } from "d3-shape";
import { Frame, XAxis, type Plot } from "./Chart.tsx";
import { linear, niceDomain, ticks, type Domain } from "./scale.ts";

type Props = {
	values: number[];
	subject: number | undefined;
	subjectLabel: string;
	median: number;
	format: (v: number) => string;
	height: number;
	label: string;
	// Room above and below the plot, so a chart beside this one can share its baseline
	top?: number;
	bottom?: number;
};

const SAMPLES = 80;
const SILVERMAN = 1.06;
const SILVERMAN_EXP = -0.2;
const MIN_BANDWIDTH_SHARE = 0.02;
const LABEL_OFFSET = 8;
const EDGE_SHARE = 0.18;
const MEDIAN_TEXT_Y = 12;
const SIDE_GAP = 6;

// The median label leans away from the player's marker so the two never collide
const medianAnchor = (median: number, subject: number | undefined) =>
	subject === undefined ? "middle" : subject >= median ? "end" : "start";

const anchorAt = (x: number, width: number) =>
	x > width * (1 - EDGE_SHARE)
		? "end"
		: x < width * EDGE_SHARE
			? "start"
			: "middle";

type Sample = { v: number; d: number };

const bandwidth = (values: number[], dom: Domain) => {
	const sd = populationSd(values) ?? 0;
	const bw = SILVERMAN * sd * values.length ** SILVERMAN_EXP;
	return Math.max(bw, (dom[1] - dom[0]) * MIN_BANDWIDTH_SHARE);
};

const kde = (values: number[], dom: Domain): Sample[] => {
	const bw = bandwidth(values, dom);
	const step = (dom[1] - dom[0]) / (SAMPLES - 1);
	return Array.from({ length: SAMPLES }, (_, i) => {
		const v = dom[0] + i * step;
		const d = values.reduce(
			(sum, x) => sum + Math.exp(-0.5 * ((v - x) / bw) ** 2),
			0,
		);
		return { v, d };
	});
};

const Marker = ({
	x,
	height,
	text,
	accent,
	anchor,
}: {
	x: number;
	height: number;
	text: string;
	accent: boolean;
	anchor: "start" | "middle" | "end";
}) => (
	<g transform={`translate(${x},0)`}>
		<line
			className={accent ? "ds-subject-line" : "ds-ref"}
			y1={accent ? -4 : MEDIAN_TEXT_Y + 6}
			y2={height}
		/>
		<text
			className={accent ? "ds-em" : undefined}
			y={accent ? -LABEL_OFFSET : MEDIAN_TEXT_Y}
			dx={anchor === "end" ? -SIDE_GAP : anchor === "start" ? SIDE_GAP : 0}
			textAnchor={anchor}
		>
			{text}
		</text>
	</g>
);

type DistributionPlotProps = Pick<
	Props,
	"subject" | "subjectLabel" | "median" | "format"
> & {
	plot: Plot;
	dom: Domain;
	samples: Sample[];
	maxD: number;
};

const densityArea = (
	x: (v: number) => number,
	y: (d: number) => number,
	baseline: number,
) =>
	area<Sample>()
		.x((s) => x(s.v))
		.y0(baseline)
		.y1((s) => y(s.d))
		.curve(curveBasis);

const DistributionPlot = ({
	plot,
	dom,
	samples,
	maxD,
	subject,
	subjectLabel,
	median,
	format,
}: DistributionPlotProps) => {
	const x = linear(dom, [0, plot.inner.width]);
	const y = linear([0, maxD], [plot.inner.height, plot.inner.height * 0.12]);
	const shape = densityArea(x, y, plot.inner.height);
	return (
		<>
			<path
				d={shape(samples) ?? undefined}
				fill="var(--surface-strong)"
				stroke="var(--mark-grey)"
			/>
			<XAxis
				values={ticks(dom, 5)}
				x={x}
				height={plot.inner.height}
				width={plot.inner.width}
				format={format}
			/>
			<Marker
				x={x(median)}
				anchor={medianAnchor(median, subject)}
				height={plot.inner.height}
				text={fill(uiStrings().distribution.median, {
					value: format(median),
				})}
				accent={false}
			/>
			{subject !== undefined ? (
				<Marker
					x={x(subject)}
					anchor={anchorAt(x(subject), plot.inner.width)}
					height={plot.inner.height}
					text={`${subjectLabel} ${format(subject)}`}
					accent
				/>
			) : null}
		</>
	);
};

export const Distribution = ({
	values,
	subject,
	subjectLabel,
	median,
	format,
	height,
	label,
	top = 28,
	bottom = 28,
}: Props) => {
	const dom = niceDomain(subject === undefined ? values : [...values, subject]);
	const samples = kde(values, dom);
	const maxD = Math.max(...samples.map((s) => s.d), 1e-9);
	return (
		<Frame
			height={height}
			label={label}
			margin={{ top, right: 16, bottom, left: 16 }}
		>
			{(plot) => (
				<DistributionPlot
					plot={plot}
					dom={dom}
					samples={samples}
					maxD={maxD}
					subject={subject}
					subjectLabel={subjectLabel}
					median={median}
					format={format}
				/>
			)}
		</Frame>
	);
};
