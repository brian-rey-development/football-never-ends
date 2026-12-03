import type { Dispatch } from "react";
import { copy } from "../../copy.ts";
import { DayCell } from "./DayCell.tsx";
import { GameCell } from "./GameCell.tsx";
import type { ScheduleAction, ScheduleDay, Team } from "./types.ts";

export type RowsInput = {
	scheduleByDay: ScheduleDay[];
	teams: Team[];
	teamsByTid: Record<number, Team | undefined>;
	godMode: boolean;
	maxDayAlreadyPlayed: number;
	dispatch: Dispatch<ScheduleAction>;
};

const getSearchValue = (row: ScheduleDay, team: Team) => {
	const gameAway = row.gamesByAwayTid[team.tid];
	const gameHome = row.gamesByHomeTid[team.tid];
	if (gameHome) {
		return gameHome.awayAbbrev;
	}
	return gameAway ? `@${gameAway.homeAbbrev}` : undefined;
};

const specialCell = (special: NonNullable<ScheduleDay["special"]>) => ({
	value:
		special === "allStarGame"
			? copy.scheduleEditor.allStarGame
			: copy.scheduleEditor.tradeDeadline,
	classNames: "text-start",
	colSpanToEnd: true,
});

const gameCells = (input: RowsInput, row: ScheduleDay) =>
	input.teams.map((team) => ({
		value: (
			<GameCell
				team={team}
				row={row}
				teams={input.teams}
				teamsByTid={input.teamsByTid}
				godMode={input.godMode}
				maxDayAlreadyPlayed={input.maxDayAlreadyPlayed}
				dispatch={input.dispatch}
			/>
		),
		searchValue: getSearchValue(row, team),
		sortValue: undefined,
		classNames: "p-0",
	}));

const dayCell = (input: RowsInput, row: ScheduleDay) => ({
	value: (
		<DayCell
			day={row.day}
			godMode={input.godMode}
			maxDayAlreadyPlayed={input.maxDayAlreadyPlayed}
			dispatch={input.dispatch}
		/>
	),
	searchValue: row.day,
	sortValue: row.day,
	classNames: "p-0",
});

export const buildRows = (input: RowsInput) =>
	input.scheduleByDay.map((row) => ({
		key: row.day,
		classNames: row.special ? "table-info" : undefined,
		data: [
			dayCell(input, row),
			...(row.special ? [specialCell(row.special)] : gameCells(input, row)),
		],
	}));
