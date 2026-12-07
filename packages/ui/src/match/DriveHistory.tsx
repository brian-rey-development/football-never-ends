import clsx from "clsx";
import type { ReactNode } from "react";
import { TeamInk, type MatchSide } from "./MatchParts.tsx";

const GRID = [25, 50, 75];
const MIDFIELD = 50;

const percent = (value: number) => `${value}%`;

export type DriveAxisTick = { at: number; label: ReactNode };

export type DriveKeyTeam = { side: MatchSide; label: ReactNode };

type DriveAxisProps = { ticks: readonly DriveAxisTick[] };

const DriveAxis = ({ ticks }: DriveAxisProps) => (
	<div className="mc-dh-row axis" aria-hidden>
		<span />
		<span className="ticks">
			{ticks.map((tick) => (
				<span key={tick.at} style={{ left: percent(tick.at) }}>
					{tick.label}
				</span>
			))}
		</span>
		<span />
	</div>
);

type DriveKeyProps = {
	teams: readonly DriveKeyTeam[];
	startLabel: ReactNode;
};

const DriveKey = ({ teams, startLabel }: DriveKeyProps) => (
	<div className="mc-dh-key">
		{teams.map((team) => (
			<span key={team.side} className={`t${team.side}`}>
				<i />
				{team.label}
			</span>
		))}
		<span className="start">
			<i />
			{startLabel}
		</span>
	</div>
);

type DriveHistoryProps = DriveAxisProps &
	DriveKeyProps & {
		children: ReactNode;
	};

// The drives of a game as rows on a shared field axis, closed by a key that names each team and the start mark
export const DriveHistory = ({
	ticks,
	teams,
	startLabel,
	children,
}: DriveHistoryProps) => (
	<div className="mc-dh">
		<DriveAxis ticks={ticks} />
		{children}
		<DriveKey teams={teams} startLabel={startLabel} />
	</div>
);

export type DriveBar = {
	left: number;
	width: number;
	back: boolean;
	start: number;
};

type DriveRowFlags = { side: MatchSide; live: boolean; touchdown: boolean };

const rowClass = ({ side, live, touchdown }: DriveRowFlags) =>
	clsx("mc-dh-row", `t${side}`, live && "live", touchdown && "td");

const DriveTrack = ({ bar }: { bar: DriveBar }) => (
	<span className="mc-track">
		{GRID.map((at) => (
			<u
				key={at}
				className={at === MIDFIELD ? "mid" : undefined}
				style={{ left: percent(at) }}
			/>
		))}
		<i
			className={bar.back ? "back" : undefined}
			style={{ left: percent(bar.left), width: percent(bar.width) }}
		/>
		<b style={{ left: percent(bar.start) }} />
	</span>
);

type DriveRowProps = DriveRowFlags & {
	title: string;
	team: ReactNode;
	plays: ReactNode;
	bar: DriveBar;
	result: ReactNode;
};

// One drive as a bar from where it began to where it stands, with the team, its play count and its result. The row carries the live and touchdown marks
export const DriveRow = ({
	side,
	live,
	touchdown,
	title,
	team,
	plays,
	bar,
	result,
}: DriveRowProps) => (
	<div className={rowClass({ side, live, touchdown })} title={title}>
		<span className="who">
			<TeamInk strong>{team}</TeamInk>
			<small>{plays}</small>
		</span>
		<DriveTrack bar={bar} />
		<span className="res">{result}</span>
	</div>
);
