import type { ReactNode } from "react";
import { TeamInk, type MatchSide } from "./MatchParts.tsx";

export type MomentLabel = {
	x: number;
	baseline: number;
	anchor: "start" | "middle" | "end";
	leader?: readonly [number, number];
};

type WinCurveProps = {
	side: MatchSide;
	axes: ReactNode;
	area: string;
	line: string;
	children: ReactNode;
};

// The win probability curve of one team, drawn as a filled step area over its line. The axes go under the curve and anything else, such as key moments, goes over it
export const WinCurve = ({
	side,
	axes,
	area,
	line,
	children,
}: WinCurveProps) => (
	<g className={`mc-wp t${side}`}>
		{axes}
		<path className="area" d={area} />
		<path className="line" d={line} />
		{children}
	</g>
);

type PeriodMarkProps = {
	startX?: number;
	labelX: number;
	labelY: number;
	height: number;
	children: ReactNode;
};

// A period on the time axis, named under its middle and with a hairline at its start, which the first period leaves out
export const PeriodMark = ({
	startX,
	labelX,
	labelY,
	height,
	children,
}: PeriodMarkProps) => (
	<g>
		{startX === undefined ? null : (
			<line className="ds-gridline" x1={startX} x2={startX} y2={height} />
		)}
		<text className="ds-tick" x={labelX} y={labelY} textAnchor="middle">
			{children}
		</text>
	</g>
);

type MomentLeaderProps = { x: number; leader: readonly [number, number] };

const MomentLeader = ({ x, leader }: MomentLeaderProps) => (
	<line className="leader" x1={x} x2={x} y1={leader[0]} y2={leader[1]} />
);

type MomentTextProps = { label: MomentLabel; children: ReactNode };

const MomentText = ({ label, children }: MomentTextProps) => (
	<text x={label.x} y={label.baseline} textAnchor={label.anchor}>
		{children}
	</text>
);

type MomentMarkProps = {
	side: MatchSide;
	x: number;
	y: number;
	radius: number;
	label?: MomentLabel;
	children: ReactNode;
};

// A key moment on the curve, a dot in the ink of the team it helped, with its label tied to it by a leader when the label had to move away
export const MomentMark = ({
	side,
	x,
	y,
	radius,
	label,
	children,
}: MomentMarkProps) => (
	<g className={`moment t${side}`}>
		{label?.leader ? <MomentLeader x={x} leader={label.leader} /> : null}
		<circle cx={x} cy={y} r={radius} />
		{label ? <MomentText label={label}>{children}</MomentText> : null}
	</g>
);

type SwingCalloutProps = {
	title: ReactNode;
	detail: ReactNode;
	side: MatchSide;
	team: ReactNode;
	change: ReactNode;
};

// The largest swing of the game in one line, with the team that gained and by how much
export const SwingCallout = ({
	title,
	detail,
	side,
	team,
	change,
}: SwingCalloutProps) => (
	<div className="mc-wp-swing">
		<div>
			<b>{title}</b>
			<small>{detail}</small>
		</div>
		<TeamInk side={side} strong>
			{team} {change}
		</TeamInk>
	</div>
);
