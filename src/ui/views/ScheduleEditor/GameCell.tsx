import clsx from "clsx";
import type { ChangeEvent, Dispatch } from "react";
import { copy, fill } from "../../copy.ts";
import { FancySelect } from "./FancySelect.tsx";
import type { ActualGame, ScheduleAction, ScheduleDay, Team } from "./types.ts";

type GameCellProps = {
	team: Team;
	row: ScheduleDay;
	teams: Team[];
	teamsByTid: Record<number, Team | undefined>;
	godMode: boolean;
	maxDayAlreadyPlayed: number;
	dispatch: Dispatch<ScheduleAction>;
};

// Highlight winner/loser of completed game
const getCompletedClassName = (game: ActualGame | undefined, tid: number) => {
	if (game?.type !== "completed") {
		return undefined;
	}
	if (game.winnerTid === undefined) {
		return "text-warning";
	}
	return game.winnerTid === tid ? "text-success" : "text-danger";
};

const getSelectValue = (
	gameHome: ActualGame | undefined,
	gameAway: ActualGame | undefined,
) => {
	if (gameHome) {
		return gameHome.awayTid;
	}
	return gameAway ? gameAway.homeTid : "noGame";
};

const getGameOptions = (game: ActualGame | undefined, team: Team) =>
	game
		? [
				{
					key: "summary",
					value: `${game.awayAbbrev} @ ${game.homeAbbrev}`,
				},
				{
					key: "delete",
					value: copy.scheduleEditor.deleteGame,
				},
				{
					key: "swapHomeAway",
					value: copy.scheduleEditor.swapHomeAway,
				},
			]
		: [
				{
					key: "summary",
					value: fill(copy.scheduleEditor.versusEllipsis, {
						abbrev: team.seasonAttrs.abbrev,
					}),
				},
			];

const getOpponentOptions = (
	{ team, row, teams }: GameCellProps,
	gameHome: ActualGame | undefined,
	gameAway: ActualGame | undefined,
) =>
	teams
		.filter((t2) => {
			// Don't show self
			if (t2.tid === team.tid) {
				return false;
			}

			// Keep team in list if it's the current opponent
			if (gameAway?.homeTid === t2.tid || gameHome?.awayTid === t2.tid) {
				return true;
			}

			// Hide all teams with other games already
			return !row.gamesByAwayTid[t2.tid] && !row.gamesByHomeTid[t2.tid];
		})
		.map((t2) => {
			return {
				key: t2.tid,
				value: t2.seasonAttrs.abbrev,
			};
		});

const dispatchTeamChange = (
	{ team, row, teamsByTid, dispatch }: GameCellProps,
	gameHome: ActualGame | undefined,
	gameAway: ActualGame | undefined,
	value: string,
) => {
	const tid = Number.parseInt(value);
	const t2 = teamsByTid[tid];
	if (!t2) {
		return;
	}
	if (gameHome) {
		dispatch({
			type: "switchAwayTeam",
			away: t2,
			game: gameHome,
		});
	} else if (gameAway) {
		dispatch({
			type: "switchHomeTeam",
			home: t2,
			game: gameAway,
		});
	} else {
		dispatch({
			type: "newGame",
			away: t2,
			home: team,
			day: row.day,
		});
	}
};

export const GameCell = (props: GameCellProps) => {
	const { team, row, godMode, maxDayAlreadyPlayed, dispatch } = props;
	const gameAway = row.gamesByAwayTid[team.tid];
	const gameHome = row.gamesByHomeTid[team.tid];
	const game = gameHome ?? gameAway;
	const completedClassName = getCompletedClassName(game, team.tid);

	const onChange = (event: ChangeEvent<HTMLSelectElement>) => {
		const value = event.target.value;
		if (value === "delete" || value === "swapHomeAway") {
			if (game) {
				dispatch({ type: value, game });
			}
		} else {
			dispatchTeamChange(props, gameHome, gameAway, value);
		}
	};

	return (
		<FancySelect
			disabled={
				!godMode || game?.type === "completed" || row.day < maxDayAlreadyPlayed
			}
			value={getSelectValue(gameHome, gameAway)}
			className={clsx(
				"px-1",
				completedClassName,
				row.gamesByAwayTid[team.tid] && completedClassName === undefined
					? "text-body-secondary"
					: undefined,
			)}
			onChange={onChange}
			onMiddleClick={
				game
					? () => {
							dispatch({
								type: "swapHomeAway",
								game,
							});
						}
					: undefined
			}
			options={[
				...getGameOptions(game, team),
				...getOpponentOptions(props, gameHome, gameAway),
			]}
		/>
	);
};
