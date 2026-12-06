import { CellSelect, Text, VisuallyHidden } from "@fne/ui";
import type { ChangeEvent, Dispatch, MouseEvent } from "react";
import { copy, fill } from "../../copy.ts";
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

type Option = { key: string | number; value: string };

const MIDDLE_BUTTON = 1;

const resultOf = (game: ActualGame | undefined, tid: number) => {
	if (game?.type !== "completed") {
		return undefined;
	}
	if (game.winnerTid === undefined) {
		return { tone: "alert", word: copy.scheduleEditor.tied } as const;
	}
	return game.winnerTid === tid
		? ({ tone: "better", word: copy.scheduleEditor.won } as const)
		: ({ tone: "worse", word: copy.scheduleEditor.lost } as const);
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

const getGameOptions = (game: ActualGame | undefined, team: Team): Option[] =>
	game
		? [
				{ key: "summary", value: `${game.awayAbbrev} @ ${game.homeAbbrev}` },
				{ key: "delete", value: copy.scheduleEditor.deleteGame },
				{ key: "swapHomeAway", value: copy.scheduleEditor.swapHomeAway },
			]
		: [
				{
					key: "summary",
					value: fill(copy.scheduleEditor.versusEllipsis, {
						abbrev: team.seasonAttrs.abbrev,
					}),
				},
			];

const isOpenOpponent = (
	{ team, row }: GameCellProps,
	t2: Team,
	gameHome: ActualGame | undefined,
	gameAway: ActualGame | undefined,
) => {
	if (t2.tid === team.tid) {
		return false;
	}
	if (gameAway?.homeTid === t2.tid || gameHome?.awayTid === t2.tid) {
		return true;
	}
	return !row.gamesByAwayTid[t2.tid] && !row.gamesByHomeTid[t2.tid];
};

const getOpponentOptions = (
	props: GameCellProps,
	gameHome: ActualGame | undefined,
	gameAway: ActualGame | undefined,
): Option[] =>
	props.teams
		.filter((t2) => isOpenOpponent(props, t2, gameHome, gameAway))
		.map((t2) => ({
			key: t2.tid,
			value: fill(
				gameAway?.homeTid === t2.tid
					? copy.scheduleEditor.awayAt
					: copy.scheduleEditor.homeVersus,
				{ abbrev: t2.seasonAttrs.abbrev },
			),
		}));

const dispatchTeamChange = (
	{ team, row, teamsByTid, dispatch }: GameCellProps,
	gameHome: ActualGame | undefined,
	gameAway: ActualGame | undefined,
	value: string,
) => {
	const t2 = teamsByTid[Number.parseInt(value)];
	if (!t2) {
		return;
	}
	if (gameHome) {
		dispatch({ type: "switchAwayTeam", away: t2, game: gameHome });
	} else if (gameAway) {
		dispatch({ type: "switchHomeTeam", home: t2, game: gameAway });
	} else {
		dispatch({ type: "newGame", away: t2, home: team, day: row.day });
	}
};

const LockedCell = ({
	text,
	result,
}: {
	text: string | undefined;
	result: ReturnType<typeof resultOf>;
}) => (
	<Text tone={result?.tone}>
		{text}
		{result ? <VisuallyHidden>{result.word}</VisuallyHidden> : null}
	</Text>
);

export const GameCell = (props: GameCellProps) => {
	const { team, row, godMode, maxDayAlreadyPlayed, dispatch } = props;
	const gameAway = row.gamesByAwayTid[team.tid];
	const gameHome = row.gamesByHomeTid[team.tid];
	const game = gameHome ?? gameAway;
	const result = resultOf(game, team.tid);
	const value = getSelectValue(gameHome, gameAway);
	const options = [
		...getGameOptions(game, team),
		...getOpponentOptions(props, gameHome, gameAway),
	];
	const text = options.find((option) => option.key === value)?.value;

	if (!godMode || game?.type === "completed" || row.day < maxDayAlreadyPlayed) {
		return <LockedCell text={text} result={result} />;
	}

	const onChange = (event: ChangeEvent<HTMLSelectElement>) => {
		const next = event.target.value;
		if (next === "delete" || next === "swapHomeAway") {
			if (game) {
				dispatch({ type: next, game });
			}
			return;
		}
		dispatchTeamChange(props, gameHome, gameAway, next);
	};
	const onMiddleClick = (event: MouseEvent<HTMLSelectElement>) => {
		if (game && event.button === MIDDLE_BUTTON) {
			event.preventDefault();
			dispatch({ type: "swapHomeAway", game });
		}
	};

	return (
		<CellSelect
			label={fill(copy.scheduleEditor.gameOf, {
				abbrev: team.seasonAttrs.abbrev,
				day: row.day,
			})}
			shown={text}
			value={value}
			onChange={onChange}
			onMouseDown={onMiddleClick}
		>
			{options.map((option) => (
				<option key={option.key} value={option.key}>
					{option.value}
				</option>
			))}
		</CellSelect>
	);
};
