import { countText } from "../../../common/countText.ts";
import type { Drive } from "../../util/matchCenter/index.ts";
import { DriveHistory, DriveRow, EmptyState } from "@fne/ui";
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

const pct = (yards: number) => (yards / FIELD_YARDS) * 100;

// Both teams drive left to right here, so every bar reads as yards from the offense's own goal line
const barOf = (drive: Drive) => {
	const lo = Math.min(drive.start, drive.end);
	const hi = Math.max(drive.start, drive.end);
	return {
		left: pct(lo),
		width: pct(Math.max(1, hi - lo)),
		back: drive.end < drive.start,
		start: pct(drive.start),
	};
};

const rowTitle = (drive: Drive, numPeriods: number) =>
	fill(copy.liveGame.driveChart.rowTitle, {
		period: periodLabel(drive.quarter, numPeriods),
		yards: drive.yards,
		duration: duration(drive.seconds),
		result: RESULT_LONG[drive.result],
	});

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
		<DriveHistory
			ticks={AXIS.map(([yd, label]) => ({ at: pct(yd), label }))}
			teams={([1, 0] as const).map((side) => ({
				side,
				label: teams[side].region,
			}))}
			startLabel={copy.liveGame.driveChart.start}
		>
			{drives.map((drive, i) => (
				<DriveRow
					key={drive.id}
					side={drive.t}
					live={!gameOver && i === drives.length - 1}
					touchdown={drive.result === "Touchdown"}
					title={rowTitle(drive, numPeriods)}
					team={teams[drive.t].abbrev}
					plays={countText(drive.plays, copy.gameShared.units.play)}
					bar={barOf(drive)}
					result={RESULT_SHORT[drive.result]}
				/>
			))}
		</DriveHistory>
	);
};
