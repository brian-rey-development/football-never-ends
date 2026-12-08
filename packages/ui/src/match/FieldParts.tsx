import type { ReactNode, Ref } from "react";

// The field drawing of the live game with its key under it, which holds the KeyItems that name each mark
export const FieldFrame = ({
	legend,
	children,
}: {
	legend: ReactNode;
	children: ReactNode;
}) => (
	<div className="mc-field">
		{children}
		<div className="mc-field-key">
			<span className="ds-key">{legend}</span>
		</div>
	</div>
);

// The defensive fronts a team showed, one row for each with its diagram and its numbers
export const FrontList = ({ children }: { children: ReactNode }) => (
	<ul className="mc-fronts">{children}</ul>
);

type FieldLogoProps = { href: string; x: number; y: number; size: number };

// The home team's logo painted at midfield of the field drawing, faint under the players
export const FieldLogo = ({ href, x, y, size }: FieldLogoProps) => (
	<image
		className="logo"
		href={href}
		x={x}
		y={y}
		width={size}
		height={size}
		preserveAspectRatio="xMidYMid meet"
	/>
);

const MARK_R = 11;

type MarkProps = {
	x: number;
	y: number;
	team: 0 | 1;
	defense: boolean;
	number: string;
};

// One of the 22 players on the field drawing, the offense filled with its team color and the defense ringed in it
export const FieldMark = ({ x, y, team, defense, number }: MarkProps) => (
	<g transform={`translate(${x} ${y})`}>
		<circle
			className={defense ? `player def t${team}` : `player t${team}`}
			r={MARK_R}
		/>
		<text
			className="player-number"
			textAnchor="middle"
			dominantBaseline="central"
		>
			{number}
		</text>
	</g>
);

export const FieldBall = ({ x, y }: { x: number; y: number }) => (
	<ellipse className="ball" cx={x} cy={y} rx={8} ry={5} />
);

// The canvas a 3D view of the field draws into, with a note over it while there is nothing to show
export const FieldStage = ({
	ref,
	note,
}: {
	ref: Ref<HTMLCanvasElement>;
	note?: string;
}) => (
	<div className="mc-stage">
		<canvas ref={ref} />
		{note ? <span className="mc-stage-note">{note}</span> : null}
	</div>
);

// The row of switches above the field drawing
export const FieldBar = ({ children }: { children: ReactNode }) => (
	<div className="mc-view">{children}</div>
);
