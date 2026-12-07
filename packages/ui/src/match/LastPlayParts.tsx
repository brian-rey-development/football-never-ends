import clsx from "clsx";
import type { ReactNode } from "react";
import { TeamInk, type MatchSide } from "./MatchParts.tsx";

// The strip above the field that names the last resolved play. With a side it takes that team's ink, and without one it holds the line that says no play is done yet
export const LastPlayCard = ({
	side,
	children,
}: {
	side?: MatchSide;
	children: ReactNode;
}) => (
	<div className={clsx("mc-last", side !== undefined && `t${side}`)}>
		{children}
	</div>
);

// The words of the last play, a heading with its period and clock, the team and what it did, and the details under them
export const LastPlayText = ({
	heading,
	team,
	title,
	more,
}: {
	heading: ReactNode;
	team: ReactNode;
	title: ReactNode;
	more: ReactNode;
}) => (
	<div>
		<p className="ctx">{heading}</p>
		<p className="what">
			<TeamInk>{team}</TeamInk> {title}
		</p>
		<p className="more">{more}</p>
	</div>
);

export type DeltaTone = "win" | "loss";

// One measured change of the last play, with its name above and its value toned by direction
export const PlayDelta = ({
	label,
	value,
	tone,
}: {
	label: ReactNode;
	value: ReactNode;
	tone?: DeltaTone;
}) => (
	<div className="mc-delta">
		<small>{label}</small>
		<b className={tone && `ds-${tone}`}>{value}</b>
	</div>
);
