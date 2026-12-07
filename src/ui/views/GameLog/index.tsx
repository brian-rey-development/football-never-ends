import { navigateLeague } from "../../util/links.ts";
import type { ReactNode } from "react";
import {
	MatchFrame,
	ButtonLink,
	Cluster,
	EmptyState,
	Icon,
	Panel,
	ProfileLayout,
	ScoreboardRow,
	Scoreboard,
	Stack,
	Tabs,
	Text,
	useViewState,
	type Column,
} from "@fne/ui";
import { countText } from "../../../common/countText.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { BoxScore } from "../LiveGame/BoxScore.tsx";
import { contextText } from "../LiveGame/MatchCenter.tsx";
import { matchScoreboard } from "../LiveGame/matchScoreboard.tsx";
import { scoreGames } from "../News/scoreGames.ts";
import { findPrevNextGids } from "./games.ts";
import {
	boxScoresDeleted,
	logRow,
	savedGame,
	type LogRow,
	type LogView,
	type SavedGame,
} from "./model.ts";
import { Overview } from "./Overview.tsx";
import { QuarterLines } from "./QuarterLines.tsx";
import { copy, fill } from "../../copy.ts";

const RESULT_TONE = { W: "win", L: "loss", T: "muted" } as const;

const teamPart = (view: LogView) =>
	view.team === "special" ? view.team : helpers.getTeamUrlPart(view.team);

const gameUrl = (view: LogView, gid: number) =>
	helpers.leagueUrl(["game_log", teamPart(view), view.season, gid]);

const goTo = (team: string, season: number) =>
	navigateLeague(["game_log", team, season]);

const gameColumns: Column<LogRow>[] = [
	{
		key: "game",
		label: copy.gameLog.columns.game,
		align: "left",
		ascendingFirst: true,
		sortValue: (row) => row.no,
		cell: (row) => row.no,
	},
	{
		key: "opponent",
		label: copy.gameLog.columns.opponent,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (row) => row.opponent,
		cell: (row) => `${row.away ? "@" : ""}${row.opponent}`,
	},
	{
		key: "result",
		label: copy.terms.result.label,
		sortValue: (row) => row.result,
		cell: (row) => <Text tone={RESULT_TONE[row.result]}>{row.result}</Text>,
	},
	{ key: "score", label: copy.gameLog.columns.score, cell: (row) => row.score },
];

const GamesPanel = ({ view }: { view: LogView }) => {
	const rows =
		view.gamesList.tid === view.tid
			? view.gamesList.games.map((game, i, games) =>
					logRow(game, view.gamesList, games.length - i),
				)
			: [];
	const table = useLeagueTable({
		name: "game-log-games",
		columns: gameColumns,
		rows,
		rowKey: (row) => row.gid,
		initialSort: { key: "game", dir: "desc" },
		selection: {
			isSelected: (row) => row.gid === view.boxScore.gid,
			onSelect: (row) =>
				navigateLeague(["game_log", teamPart(view), view.season, row.gid]),
		},
		empty: copy.gameLog.noGames,
	});
	return (
		<Panel
			title={copy.terms.games.label}
			sub={countText(rows.length, copy.league.shared.nouns.game)}
			flush
		>
			{table.body}
		</Panel>
	);
};

// Quiet links with a chevron, because two outlined buttons in the scoreboard footer outweighed the score above them
const NextPrev = ({ view }: { view: LogView }) => {
	const { prevGid, nextGid } = findPrevNextGids(
		view.gamesList.games,
		view.boxScore.gid,
	);
	return (
		<Cluster gap="xs">
			{prevGid === undefined ? null : (
				<ButtonLink
					variant="quiet"
					href={gameUrl(view, prevGid)}
					data-no-scroll-reset
				>
					<Icon name="chevronLeft" />
					{copy.gameLog.previous}
				</ButtonLink>
			)}
			{nextGid === undefined ? null : (
				<ButtonLink
					variant="quiet"
					href={gameUrl(view, nextGid)}
					data-no-scroll-reset
				>
					{copy.gameLog.next}
					<Icon name="chevronRight" />
				</ButtonLink>
			)}
		</Cluster>
	);
};

type Section = "overview" | "boxScore";

const SECTIONS: { id: Section; label: string }[] = [
	{ id: "overview", label: copy.gameLog.tabs.overview },
	{ id: "boxScore", label: copy.gameLog.tabs.boxScore },
];

const GameSection = ({
	section,
	view,
	game,
}: {
	section: Section;
	view: LogView;
	game: SavedGame;
}) =>
	section === "overview" ? (
		<Overview game={game} pictures={view.extras.pictures} />
	) : (
		<BoxScore teams={game.teams} numPeriods={game.numPeriods} />
	);

const Board = ({ view, game }: { view: LogView; game: SavedGame }) => (
	<Scoreboard
		size="hero"
		{...matchScoreboard({
			teams: game.teams,
			period: "",
			time: "",
			current: undefined,
			drive: undefined,
			gameOver: true,
			context: [contextText(game), game.overtime].filter(Boolean).join(" "),
			line: undefined,
			action: <NextPrev view={view} />,
			summary: <QuarterLines game={game} />,
		})}
	/>
);

const framed = (game: SavedGame, children: ReactNode) => (
	<MatchFrame colors={[game.teams[0].colors, game.teams[1].colors]} embedded>
		{children}
	</MatchFrame>
);

const DeletedNote = () => (
	<Panel>
		<EmptyState>
			{copy.gameLog.deleted.before}{" "}
			<a href={helpers.leagueUrl(["settings"])}>{copy.gameLog.deleted.link}</a>{" "}
			{copy.gameLog.deleted.after}
		</EmptyState>
	</Panel>
);

const NoGame = ({ deleted }: { deleted: boolean }) =>
	deleted ? (
		<DeletedNote />
	) : (
		<Panel>
			<EmptyState>{copy.gameLog.noGameSelected}</EmptyState>
		</Panel>
	);

const Selectors = ({ view }: { view: LogView }) => {
	const tid = view.team === "special" ? undefined : view.team;
	return (
		<>
			{tid === undefined ? null : (
				<TeamSelect
					value={tid}
					onChange={(_, slug) => goTo(slug, view.season)}
				/>
			)}
			<SeasonSelect
				value={view.season}
				onChange={(season) =>
					goTo(
						tid === undefined ? "special" : helpers.getTeamUrlPart(tid),
						season,
					)
				}
			/>
		</>
	);
};

// One team's season game by game and the selected game's scoreboard, overview and box score, as one profile on every route
const GameLog = (view: LogView) => {
	const { season: currentSeason } = useLocal(["season"]);
	const [section, setSection] = useViewState<Section>("section", "overview");
	const game = savedGame(view);
	const deleted =
		boxScoresDeleted(view, currentSeason) && view.boxScore.gid < 0;
	return (
		<ProfileLayout
			identity={{
				name: copy.gameLog.pageTitle,
				context: fill(copy.gameLog.context, { season: view.season }),
				actions: <Selectors view={view} />,
				board: game
					? framed(game, <Board view={view} game={game} />)
					: undefined,
			}}
			side={<GamesPanel view={view} />}
			main={
				game ? (
					framed(
						game,
						<Stack>
							<Tabs
								items={SECTIONS}
								value={section}
								onChange={setSection}
								label={copy.gameLog.tabs.label}
							/>
							<GameSection section={section} view={view} game={game} />
						</Stack>,
					)
				) : (
					<NoGame deleted={deleted} />
				)
			}
		>
			{game && view.extras.results.length > 0 ? (
				<ScoreboardRow
					title={copy.gameLog.otherGames}
					games={scoreGames({ ...view.extras, season: view.season })}
				/>
			) : null}
		</ProfileLayout>
	);
};

export default GameLog;
