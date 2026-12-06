import { useId, useState, type MouseEvent } from "react";
import { ChartTooltip, Frame, YGrid, type ChartTip } from "@fne/ui";
import { linear } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { periodLabel, type TeamLabel } from "../LiveGame/format.ts";
import type { FlowPoint, ScoreFlow as Flow } from "./model.ts";

type Side = 0 | 1;
type Scale = (v: number) => number;
type Scales = { x: Scale; y: Scale };
type Teams = readonly [TeamLabel, TeamLabel];

const HEIGHT = 220;
const MARGIN = { top: 8, right: 0, bottom: 28, left: 28 };
const LEAD_STEP = 7;
const WIDE_LEAD = 21;
const AXIS_GAP = 20;
const SIDE_INSET = 8;
const SIDE_HEIGHT = 14;
const DOT_R = 3.5;
const F = copy.gameLog.flow;
const TEAM = ["var(--mc-t0)", "var(--mc-t1)"] as const;
const GRIDLINE = {
	stroke: "var(--line-soft)",
	strokeWidth: "var(--stroke-hairline)",
};
const AXIS = { stroke: "var(--line)", strokeWidth: "var(--stroke-hairline)" };
const AREA_OPACITY = 0.16;
const DOT_STROKE = 1.5;
const SIDE_WEIGHT = 600;

// The away team is listed first everywhere on the page, so its lead is drawn above the line
const leadOf = (p: FlowPoint) => p.score[1] - p.score[0];

const ceilingOf = (points: readonly FlowPoint[]) => {
	const top = Math.max(...points.map((p) => Math.abs(leadOf(p))));
	return Math.max(LEAD_STEP, Math.ceil(top / LEAD_STEP) * LEAD_STEP);
};

const ticksTo = (ceiling: number) => {
	const step = ceiling > WIDE_LEAD ? LEAD_STEP * 2 : LEAD_STEP;
	const count = Math.floor(ceiling / step);
	return Array.from({ length: count * 2 + 1 }, (_, i) => (i - count) * step);
};

const linePath = (points: readonly FlowPoint[], s: Scales) =>
	points
		.map((p, i) =>
			i === 0
				? `M${s.x(p.seconds)},${s.y(leadOf(p))}`
				: `H${s.x(p.seconds)}V${s.y(leadOf(p))}`,
		)
		.join("");

const scorerOf = (point: FlowPoint, before: FlowPoint): Side =>
	point.score[1] !== before.score[1] ? 1 : 0;

const scores = (points: readonly FlowPoint[]) =>
	points.slice(1, -1).map((point, i) => ({
		point,
		side: scorerOf(point, points[i] ?? point),
	}));

const Periods = ({
	flow,
	numPeriods,
	x,
	height,
}: {
	flow: Flow;
	numPeriods: number;
	x: Scale;
	height: number;
}) => (
	<g>
		{Array.from({ length: flow.periods }, (_, i) => {
			const start = i * flow.periodSeconds;
			return (
				<g key={i}>
					{i > 0 ? (
						<line style={GRIDLINE} x1={x(start)} x2={x(start)} y2={height} />
					) : null}
					<text
						x={x(start + flow.periodSeconds / 2)}
						y={height + AXIS_GAP}
						textAnchor="middle"
					>
						{periodLabel(i + 1, numPeriods)}
					</text>
				</g>
			);
		})}
	</g>
);

// The same lead line drawn twice, each copy clipped to its own half, so the fill and the stroke take the color of whoever is ahead
const Lead = ({
	flow,
	scales,
	width,
	height,
}: {
	flow: Flow;
	scales: Scales;
	width: number;
	height: number;
}) => {
	const id = useId();
	const zero = scales.y(0);
	const line = linePath(flow.points, scales);
	const area = `${line}V${zero}H${scales.x(0)}Z`;
	const halves = [
		{ side: 1, y: 0, height: zero },
		{ side: 0, y: zero, height: height - zero },
	] as const;
	return (
		<g>
			{halves.map((half) => (
				<g key={half.side}>
					<clipPath id={`${id}${half.side}`}>
						<rect y={half.y} width={width} height={half.height} />
					</clipPath>
					<g clipPath={`url(#${id}${half.side})`}>
						<path
							d={area}
							style={{ fill: TEAM[half.side], opacity: AREA_OPACITY }}
						/>
						<path
							d={line}
							style={{
								fill: "none",
								stroke: TEAM[half.side],
								strokeWidth: "var(--stroke-mark)",
								strokeLinejoin: "round",
							}}
						/>
					</g>
				</g>
			))}
			<line style={AXIS} x2={width} y1={zero} y2={zero} />
		</g>
	);
};

const sideStyle = (side: Side) => ({
	fill: TEAM[side],
	fontSize: "var(--text-sm)",
	fontWeight: SIDE_WEIGHT,
});

const Sides = ({ teams, height }: { teams: Teams; height: number }) => (
	<g>
		<text style={sideStyle(1)} x={SIDE_INSET} y={SIDE_HEIGHT}>
			{fill(F.ahead, { team: teams[1].abbrev })}
		</text>
		<text style={sideStyle(0)} x={SIDE_INSET} y={height - SIDE_INSET}>
			{fill(F.ahead, { team: teams[0].abbrev })}
		</text>
	</g>
);

const tipText = (point: FlowPoint, teams: Teams) => (
	<>
		<b>
			{fill(F.score, {
				away: teams[1].abbrev,
				awayPts: point.score[1],
				home: teams[0].abbrev,
				homePts: point.score[0],
			})}
		</b>
		{point.quarter && point.time
			? fill(F.when, { quarter: point.quarter, time: point.time })
			: F.kickoff}
	</>
);

// Hovering reads the score as it stood at that moment, pinned to the play that set it
const useFlowTip = (flow: Flow, teams: Teams) => {
	const [tip, setTip] = useState<ChartTip>();
	const onMove = (e: MouseEvent<SVGRectElement>, s: Scales) => {
		const box = e.currentTarget.getBoundingClientRect();
		const seconds =
			((e.clientX - box.left) / box.width) * flow.periods * flow.periodSeconds;
		const point = flow.points
			.slice(0, -1)
			.findLast((p) => p.seconds <= seconds);
		setTip(
			point && {
				left: s.x(point.seconds) + MARGIN.left,
				top: s.y(leadOf(point)) + MARGIN.top,
				content: tipText(point, teams),
			},
		);
	};
	return { tip, onMove, clear: () => setTip(undefined) };
};

// Who led and by how much across the game: the away team's lead rises above the line and the home team's falls below it
export const GameFlow = ({
	flow,
	teams,
	numPeriods,
}: {
	flow: Flow;
	teams: Teams;
	numPeriods: number;
}) => {
	const ceiling = ceilingOf(flow.points);
	const hover = useFlowTip(flow, teams);
	return (
		<Frame
			height={HEIGHT}
			margin={MARGIN}
			label={fill(F.label, { away: teams[1].abbrev, home: teams[0].abbrev })}
			overlay={<ChartTooltip tip={hover.tip} />}
		>
			{({ inner }) => {
				const scales = {
					x: linear([0, flow.periods * flow.periodSeconds], [0, inner.width]),
					y: linear([-ceiling, ceiling], [inner.height, 0]),
				};
				return (
					<>
						<YGrid
							values={ticksTo(ceiling)}
							y={scales.y}
							width={inner.width}
							format={(v) => String(Math.abs(v))}
						/>
						<Periods
							flow={flow}
							numPeriods={numPeriods}
							x={scales.x}
							height={inner.height}
						/>
						<Lead
							flow={flow}
							scales={scales}
							width={inner.width}
							height={inner.height}
						/>
						<Sides teams={teams} height={inner.height} />
						{scores(flow.points).map(({ point, side }) => (
							<circle
								key={point.seconds}
								style={{
									fill: TEAM[side],
									stroke: "var(--surface)",
									strokeWidth: DOT_STROKE,
								}}
								cx={scales.x(point.seconds)}
								cy={scales.y(leadOf(point))}
								r={DOT_R}
							/>
						))}
						<rect
							fill="transparent"
							width={inner.width}
							height={inner.height}
							onMouseMove={(e) => hover.onMove(e, scales)}
							onMouseLeave={hover.clear}
						/>
					</>
				);
			}}
		</Frame>
	);
};
