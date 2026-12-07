import type { ReactNode } from "react";
import type { MatchSide } from "../match/MatchParts.tsx";

// The timeouts a team has left as dots, the used ones dimmed
export const TimeoutDots = ({
	side,
	left,
	total,
	title,
}: {
	side: MatchSide;
	left: number;
	total: number;
	title: string;
}) => (
	<span className={`mc-timeouts t${side}`} title={title}>
		{Array.from({ length: total }, (_, i) => (
			<i key={i} className={i < left ? "on" : undefined} />
		))}
	</span>
);

// The dot beside a team's score that shows who has the ball, hidden for the other team
export const BallMark = ({
	held,
	title,
}: {
	held: boolean;
	title?: string;
}) => (
	<i className={held ? "mc-ball-mark" : "mc-ball-mark off"} title={title} />
);

// The word that flags a game still being played
export const LiveStatus = ({ children }: { children: ReactNode }) => (
	<b className="mc-status live">
		<i aria-hidden /> {children}
	</b>
);

// The middle of the scoreboard, with the period, then the clock or what a finished game shows, then the down and distance
export const BoardCenter = ({
	heading,
	clock,
	summary,
	situation,
}: {
	heading: string;
	clock?: string;
	summary?: ReactNode;
	situation?: string;
}) => (
	<div className="mc-board-center">
		<small>{heading}</small>
		{clock === undefined ? summary : <span className="clock">{clock}</span>}
		{situation ? <span className="sit">{situation}</span> : null}
	</div>
);

// The line in the scoreboard footer that says how the current drive is going, in the ink of the team with the ball
export const DriveText = ({
	side,
	children,
}: {
	side: MatchSide;
	children: ReactNode;
}) => <span className={`mc-drive-text t${side}`}>{children}</span>;
