import { snapRange } from "@fne/kernel";
import { useState, type ReactNode } from "react";
import { GRADE_STEP } from "@fne/football";
import {
	ChartTooltip,
	Frame,
	RefLine,
	XAxis,
	YGrid,
	linear,
	niceDomain,
	padDomain,
	ticks,
	type ChartTip,
	type Domain,
} from "@fne/ui";

export type RangePoint = {
	id: number;
	name: string;
	x: number;
	lo: number;
	hi: number;
	subject: boolean;
	tip: ReactNode;
};

type Props = {
	points: RangePoint[];
	xLabel: string;
	yLabel: string;
	formatX: (v: number) => string;
	reference?: { value: number; label: string };
	onSelect?: (id: number) => void;
	height: number;
	label: string;
};

const MARGIN = { top: 16, right: 16, bottom: 46, left: 48 };
const DOMAIN_PAD = 0.04;
const MARK_WIDTH = 6;
const MIN_MARK = 6;
const HIT_WIDTH = 14;

type Scales = { x: (v: number) => number; y: (v: number) => number };

const markBox = (p: RangePoint, { x, y }: Scales) => {
	const [lo, hi] = snapRange(p, GRADE_STEP);
	const top = y(hi);
	const height = Math.max(MIN_MARK, y(lo) - top);
	return { left: x(p.x) - MARK_WIDTH / 2, top, height };
};

// A scouted value stays an interval on the chart too: each player is a short bar spanning what the scouts believe, never a precise dot
const Mark = ({ p, scales }: { p: RangePoint; scales: Scales }) => {
	const box = markBox(p, scales);
	return (
		<rect
			className={
				p.subject ? "ds-range-mark ds-range-mark-subject" : "ds-range-mark"
			}
			x={box.left}
			y={box.top}
			width={MARK_WIDTH}
			height={box.height}
			rx={MARK_WIDTH / 2}
		/>
	);
};

const AxisLabels = ({
	xLabel,
	yLabel,
	width,
	height,
}: {
	xLabel: string;
	yLabel: string;
	width: number;
	height: number;
}) => (
	<>
		<text
			className="ds-label"
			x={width / 2}
			y={height + 40}
			textAnchor="middle"
		>
			{xLabel}
		</text>
		<text
			className="ds-label"
			transform={`translate(${-36},${height / 2}) rotate(-90)`}
			textAnchor="middle"
		>
			{yLabel}
		</text>
	</>
);

const yDomainOf = (points: RangePoint[]): Domain =>
	padDomain(niceDomain(points.flatMap((p) => [p.lo, p.hi])), DOMAIN_PAD);

export const RangeScatter = ({
	points,
	xLabel,
	yLabel,
	formatX,
	reference,
	onSelect,
	height,
	label,
}: Props) => {
	const [tip, setTip] = useState<ChartTip>();
	const xDom = padDomain(niceDomain(points.map((p) => p.x)), DOMAIN_PAD);
	const yDom = yDomainOf(points);
	const ordered = points.toSorted(
		(a, b) => Number(a.subject) - Number(b.subject),
	);
	return (
		<Frame
			height={height}
			label={label}
			margin={MARGIN}
			overlay={<ChartTooltip tip={tip} />}
		>
			{(plot) => {
				const scales = {
					x: linear(xDom, [0, plot.inner.width]),
					y: linear(yDom, [plot.inner.height, 0]),
				};
				const show = (p: RangePoint) =>
					setTip({
						left: scales.x(p.x) + MARGIN.left,
						top: markBox(p, scales).top + MARGIN.top,
						content: p.tip,
					});
				return (
					<>
						<YGrid
							values={ticks(yDom, 4)}
							y={scales.y}
							width={plot.inner.width}
							format={String}
						/>
						<XAxis
							values={ticks(xDom, 5)}
							x={scales.x}
							height={plot.inner.height}
							width={plot.inner.width}
							format={formatX}
						/>
						{reference ? (
							<RefLine y1={scales.y(reference.value)} x2={plot.inner.width} />
						) : null}
						<AxisLabels
							xLabel={xLabel}
							yLabel={yLabel}
							width={plot.inner.width}
							height={plot.inner.height}
						/>
						{ordered.map((p) => (
							<g
								key={p.id}
								className={onSelect ? "ds-hit" : undefined}
								onMouseEnter={() => show(p)}
								onMouseLeave={() => setTip(undefined)}
								onClick={onSelect ? () => onSelect(p.id) : undefined}
							>
								<Mark p={p} scales={scales} />
								<rect
									x={scales.x(p.x) - HIT_WIDTH / 2}
									y={markBox(p, scales).top - 4}
									width={HIT_WIDTH}
									height={markBox(p, scales).height + 8}
									fill="transparent"
								/>
							</g>
						))}
					</>
				);
			}}
		</Frame>
	);
};
