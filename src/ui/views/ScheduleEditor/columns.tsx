import type { Column } from "@fne/ui";
import type { Dispatch } from "react";
import { TIME_BETWEEN_GAMES } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { DayCell } from "./DayCell.tsx";
import { GameCell } from "./GameCell.tsx";
import type { ScheduleAction, ScheduleDay, Team } from "./types.ts";

export const teamLabel = (team: Team, userTid: number) =>
	team.tid === userTid ? (
		<strong>{team.seasonAttrs.abbrev}</strong>
	) : (
		team.seasonAttrs.abbrev
	);

export const teamTip = (team: Team) =>
	`${team.seasonAttrs.region} ${team.seasonAttrs.name}`;

type Input = {
	teams: Team[];
	teamsByTid: Record<number, Team | undefined>;
	userTid: number;
	godMode: boolean;
	maxDayAlreadyPlayed: number;
	dispatch: Dispatch<ScheduleAction>;
};

export const scheduleColumns = (input: Input): Column<ScheduleDay>[] => [
	{
		key: "day",
		label: helpers.upperCaseFirstLetter(TIME_BETWEEN_GAMES),
		cell: (row) => (
			<DayCell
				day={row.day}
				godMode={input.godMode}
				maxDayAlreadyPlayed={input.maxDayAlreadyPlayed}
				dispatch={input.dispatch}
			/>
		),
	},
	...input.teams.map((team): Column<ScheduleDay> => ({
		key: String(team.tid),
		label: teamLabel(team, input.userTid),
		tip: teamTip(team),
		align: "center",
		cell: (row) => (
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
	})),
];

export const specialLabel = (special: ScheduleDay["special"]) => {
	if (!special) {
		return undefined;
	}
	return special === "allStarGame"
		? copy.scheduleEditor.allStarGame
		: copy.scheduleEditor.tradeDeadline;
};
