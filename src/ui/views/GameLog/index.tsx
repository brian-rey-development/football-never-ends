import useTitleBar from "../../hooks/useTitleBar.tsx";
import { navigateLeague } from "../../util/links.ts";
import { useMemo, useState } from "react";
import {
	ButtonLink,
	Cluster,
	Table,
	EmptyState,
	EntityHeader,
	Grid,
	GridColumn,
	Icon,
	Page,
	Panel,
	ScoreboardRow,
	Scoreboard,
	Tabs,
	type Column,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { matchAccentVars } from "@fne/ui";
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

const RESULT_CLASS = { W: "ds-win", L: "ds-loss", T: "ds-muted" } as const;

const teamPart = (view: LogView) =>
	view.team === "special" ? view.team : helpers.getTeamUrlPart(view.team);

const gameUrl = (view: LogView, gid: number) =>
	helpers.leagueUrl(["game_log", teamPart(view), view.season, gid]);

const goTo = (team: string, season: number) =>
	navigateLeague(["game_log", team, season]);

const gameColumns = (view: LogView): Column<LogRow>[] => [
	{
		key: "opponent",
		label: copy.gameLog.columns.opponent,
		align: "left",
		cell: (row) => (
			<a href={gameUrl(view, row.gid)} data-no-scroll-reset>
				{row.away ? "@" : ""}
				{row.opponent}
			</a>
		),
	},
	{
		key: "result",
		label: copy.terms.result.label,
		cell: (row) => (
			<span className={RESULT_CLASS[row.result]}>{row.result}</span>
		),
	},
	{ key: "score", label: copy.gameLog.columns.score, cell: (row) => row.score },
];

const GamesPanel = ({ view }: { view: LogView }) => {
	const rows =
		view.gamesList.tid === view.tid
			? view.gamesList.games.map((game) => logRow(game, view.gamesList))
			: [];
	return (
		<GridColumn span={3} sticky>
			<Panel title={copy.terms.games.label} flush>
				<Table
					columns={gameColumns(view)}
					rows={rows}
					rowKey={(row) => row.gid}
					isSubject={(row) => row.gid === view.boxScore.gid}
					dense
					empty={copy.gameLog.noGames}
				/>
			</Panel>
		</GridColumn>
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

const WITH_LIST = 9;
const FULL = 12;

// The tabs take the full row so the report and the games list start on the same line below them. The box score takes the whole width, because two team tables side by side do not fit beside the list
const GameReport = ({ view, game }: { view: LogView; game: SavedGame }) => {
	const [section, setSection] = useState<Section>("overview");
	const style = useMemo(
		() => matchAccentVars([game.teams[0].colors, game.teams[1].colors]),
		[game.teams],
	);
	return (
		<div className="mc mc-embedded" style={style}>
			<Grid>
				<GridColumn span={12}>
					<Board view={view} game={game} />
					<Tabs
						items={SECTIONS}
						value={section}
						onChange={setSection}
						label={copy.gameLog.tabs.label}
					/>
				</GridColumn>
				<GridColumn span={section === "overview" ? WITH_LIST : FULL}>
					<GameSection section={section} view={view} game={game} />
				</GridColumn>
				{section === "overview" ? <GamesPanel view={view} /> : null}
			</Grid>
			{view.extras.results.length > 0 ? (
				<ScoreboardRow
					title={copy.gameLog.otherGames}
					games={scoreGames({ ...view.extras, season: view.season })}
				/>
			) : null}
		</div>
	);
};

const NoGameSelected = ({ view }: { view: LogView }) => (
	<Grid>
		<Panel span={9}>
			<EmptyState>{copy.gameLog.noGameSelected}</EmptyState>
		</Panel>
		<GamesPanel view={view} />
	</Grid>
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

const GameBody = ({ view }: { view: LogView }) => {
	const game = savedGame(view);
	return game ? (
		<GameReport view={view} game={game} />
	) : (
		<NoGameSelected view={view} />
	);
};

// One team's season game by game, with the selected game's overview and box score beside the list
const GameLog = (view: LogView) => {
	useTitleBar({
		title: copy.gameLog.title,
		hideBar: true,
		dropdown: {
			fields: [
				{
					key: "team",
					options: { type: "teams" },
					value: view.team,
				},
				{ key: "season", options: { type: "seasons" }, value: view.season },
			],
			view: "gameLog",
			params: { gid: view.boxScore.gid },
		},
	});
	const { season: currentSeason } = useLocal(["season"]);
	const tid = view.team === "special" ? undefined : view.team;
	return (
		<Page>
			<EntityHeader
				context={fill(copy.gameLog.context, { season: view.season })}
				title={copy.gameLog.pageTitle}
				actions={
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
				}
			/>
			{boxScoresDeleted(view, currentSeason) && view.boxScore.gid < 0 ? (
				<DeletedNote />
			) : (
				<GameBody view={view} />
			)}
		</Page>
	);
};

export default GameLog;
