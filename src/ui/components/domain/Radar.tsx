import { snapRange } from "@fne/kernel";
import { useState } from "react";
import { GRADE_STEP, rangeLabel } from "@fne/football";
import { ChartBox, ChartTooltip, type ChartTip, Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type RadarAxis = {
	key: string;
	label: string;
	lo: number;
	hi: number;
	reference: number | undefined;
};

type Props = {
	axes: RadarAxis[];
	max: number;
	height: number;
	label: string;
};

const RINGS = [0.25, 0.5, 0.75, 1];
const LABEL_GAP = 14;
const SIDE_ROOM = 96;
const VERTICAL_ROOM = 28;
const HIT_RADIUS = 10;
const NEAR_CENTER = 0.05;

type Point = readonly [number, number];

const angleOf = (i: number, n: number) => (Math.PI * 2 * i) / n - Math.PI / 2;

const pointAt = (i: number, n: number, r: number): Point => [
	Math.cos(angleOf(i, n)) * r,
	Math.sin(angleOf(i, n)) * r,
];

const polygon = (points: Point[]) =>
	points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

const anchorFor = (x: number, radius: number) => {
	if (Math.abs(x) < radius * NEAR_CENTER) {
		return "middle";
	}
	return x > 0 ? "start" : "end";
};

const Grid = ({ n, radius }: { n: number; radius: number }) => (
	<g className="ds-radar-grid">
		{RINGS.map((ring) => (
			<polygon
				key={ring}
				points={polygon(
					Array.from({ length: n }, (_, i) => pointAt(i, n, radius * ring)),
				)}
			/>
		))}
		{Array.from({ length: n }, (_, i) => {
			const [x, y] = pointAt(i, n, radius);
			return <line key={i} x2={x} y2={y} />;
		})}
	</g>
);

const Labels = ({ axes, radius }: { axes: RadarAxis[]; radius: number }) => (
	<g>
		{axes.map((axis, i) => {
			const [x, y] = pointAt(i, axes.length, radius + LABEL_GAP);
			return (
				<text
					key={axis.key}
					x={x}
					y={y}
					dy="0.32em"
					textAnchor={anchorFor(x, radius)}
				>
					{axis.label}
				</text>
			);
		})}
	</g>
);

const tipFor = (axis: RadarAxis) => (
	<>
		<b>{axis.label}</b>
		{rangeLabel(axis)}
		{axis.reference !== undefined ? (
			<Text tone="muted" as="div">
				{fill(copy.radar.starterAverage, { value: axis.reference })}
			</Text>
		) : null}
	</>
);

type Shape = {
	axes: RadarAxis[];
	max: number;
	radius: number;
};

const shapeOf = ({ axes, max, radius }: Shape) => {
	const n = axes.length;
	const scaled = (value: number) => (Math.min(value, max) / max) * radius;
	return {
		outer: axes.map((a, i) =>
			pointAt(i, n, scaled(snapRange(a, GRADE_STEP)[1])),
		),
		inner: axes.map((a, i) =>
			pointAt(i, n, scaled(snapRange(a, GRADE_STEP)[0])),
		),
		reference: axes.map((a, i) => pointAt(i, n, scaled(a.reference ?? 0))),
		hasReference: axes.every((a) => a.reference !== undefined),
	};
};

const radiusFor = (width: number, height: number) =>
	Math.max(0, Math.min(width / 2 - SIDE_ROOM, height / 2 - VERTICAL_ROOM));

const RadarPlot = ({
	axes,
	max,
	width,
	height,
	onTip,
}: Omit<Props, "label"> & {
	width: number;
	onTip: (tip: ChartTip | undefined) => void;
}) => {
	const radius = radiusFor(width, height);
	const { outer, inner, reference, hasReference } = shapeOf({
		axes,
		max,
		radius,
	});
	const [cx, cy] = [width / 2, height / 2];
	return (
		<g transform={`translate(${cx},${cy})`}>
			<Grid n={axes.length} radius={radius} />
			{hasReference ? (
				<polygon className="ds-radar-ref" points={polygon(reference)} />
			) : null}
			<polygon className="ds-radar-reach" points={polygon(outer)} />
			<polygon className="ds-radar-floor" points={polygon(inner)} />
			{outer.map(([x, y], i) => (
				<circle
					key={axes[i]!.key}
					cx={x}
					cy={y}
					r={HIT_RADIUS}
					className="ds-radar-hit"
					onMouseEnter={() =>
						onTip({ left: cx + x, top: cy + y, content: tipFor(axes[i]!) })
					}
					onMouseLeave={() => onTip(undefined)}
				/>
			))}
			<Labels axes={axes} radius={radius} />
		</g>
	);
};

export const Radar = ({ axes, max, height, label }: Props) => {
	const [tip, setTip] = useState<ChartTip>();
	return (
		<ChartBox
			height={height}
			label={label}
			overlay={<ChartTooltip tip={tip} />}
		>
			{(width) => (
				<RadarPlot
					axes={axes}
					max={max}
					height={height}
					width={width}
					onTip={setTip}
				/>
			)}
		</ChartBox>
	);
};
