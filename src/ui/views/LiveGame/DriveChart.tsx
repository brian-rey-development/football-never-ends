import { countText } from "../../../common/countText.ts";
import type { CSSProperties } from "react";
import type { Drive } from "../../util/matchCenter/index.ts";
import { EmptyState } from "@fne/ui";
import {
	duration,
	periodLabel,
	RESULT_LONG,
	RESULT_SHORT,
	type TeamLabel,
} from "./format.ts";
import { copy, fill } from "../../copy.ts";

const FIELD_YARDS = 100;
const AXIS: [number, string][] = [
	[0, copy.liveGame.driveChart.own],
	[25, "25"],
	[50, "50"],
	[75, "25"],
	[100, copy.liveGame.driveChart.opp],
];
const GRID = [25, 50, 75];

const pct = (yards: number) => `${(yards / FIELD_YARDS) * 100}%`;

// Both teams drive left to right here, so every bar reads as yards from the offense's own goal line
const barStyle = (drive: Drive): CSSProperties => {
	const lo = Math.min(drive.start, drive.end);
	const hi = Math.max(drive.start, drive.end);
	return { left: pct(lo), width: pct(Math.max(1, hi - lo)) };
};

const Track = ({ drive }: { drive: Drive }) => (
	<span className="mc-track">
		{GRID.map((g) => (
			<u
				key={g}
				className={g === 50 ? "mid" : undefined}
				style={{ left: `${g}%` }}
			/>
		))}
		<i
			className={drive.end < drive.start ? "back" : undefined}
			style={barStyle(drive)}
		/>
		<b style={{ left: pct(drive.start) }} />
	</span>
);

const rowTitle = (drive: Drive, numPeriods: number) =>
	fill(copy.liveGame.driveChart.rowTitle, {
		period: periodLabel(drive.quarter, numPeriods),
		yards: drive.yards,
		duration: duration(drive.seconds),
		result: RESULT_LONG[drive.result],
	});

const DriveRow = ({
	drive,
	teams,
	numPeriods,
	live,
}: {
	drive: Drive;
	teams: readonly [TeamLabel, TeamLabel];
	numPeriods: number;
	live: boolean;
}) => (
	<div
		className={`mc-dh-row t${drive.t}${live ? " live" : ""}${drive.result === "Touchdown" ? " td" : ""}`}
		title={rowTitle(drive, numPeriods)}
	>
		<span className="who">
			<b className="mc-team-ink">{teams[drive.t].abbrev}</b>
			<small>{countText(drive.plays, copy.gameShared.units.play)}</small>
		</span>
		<Track drive={drive} />
		<span className="res">{RESULT_SHORT[drive.result]}</span>
	</div>
);

export const DriveChart = ({
	drives,
	teams,
	numPeriods,
	gameOver,
}: {
	drives: readonly Drive[];
	teams: readonly [TeamLabel, TeamLabel];
	numPeriods: number;
	gameOver: boolean;
}) => {
	if (drives.length === 0) {
		return <EmptyState>{copy.liveGame.driveChart.empty}</EmptyState>;
	}
	return (
		<div className="mc-dh">
			<div className="mc-dh-row axis" aria-hidden>
				<span />
				<span className="ticks">
					{AXIS.map(([yd, label]) => (
						<span key={yd} style={{ left: pct(yd) }}>
							{label}
						</span>
					))}
				</span>
				<span />
			</div>
			{drives.map((drive, i) => (
				<DriveRow
					key={drive.id}
					drive={drive}
					teams={teams}
					numPeriods={numPeriods}
					live={!gameOver && i === drives.length - 1}
				/>
			))}
			<div className="mc-dh-key">
				{([1, 0] as const).map((tn) => (
					<span key={tn} className={`t${tn}`}>
						<i />
						{teams[tn].region}
					</span>
				))}
				<span className="start">
					<i />
					{copy.liveGame.driveChart.start}
				</span>
			</div>
		</div>
	);
};
