import { signed } from "@fne/kernel";
import { isGame, type ScheduleGame, type ScheduleSummary } from "@fne/football";
import {
	Cluster,
	DivergingBar,
	EmptyState,
	Panel,
	StatGrid,
	Table,
	TeamLabel,
	TextLink,
	recordText,
	scoreText,
	type Column,
	type StatItem,
	Text,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { teamSlug } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import { OutcomeLetter } from "../Schedule/Outcome.tsx";
import { copy, fill } from "../../copy.ts";

const RECENT = 5;

type Played = ScheduleGame & { result: NonNullable<ScheduleGame["result"]> };

const isPlayed = (game: ScheduleGame): game is Played =>
	game.result !== undefined;

const lastGames = (summary: ScheduleSummary): Played[] =>
	summary.rows.filter(isGame).filter(isPlayed).slice(-RECENT);

const marginOf = (game: Played) => game.result.pts - game.result.oppPts;

const countOf = (games: Played[], outcome: "W" | "L" | "T") =>
	games.filter((game) => game.result.outcome === outcome).length;

const weekText = (game: ScheduleGame) =>
	game.week === undefined
		? copy.terms.playoffs.label
		: fill(copy.leagueDashboard.form.week, { week: game.week });

const recordItem = (games: Played[], note: string): StatItem => ({
	label: copy.leagueDashboard.form.record,
	value: recordText(
		countOf(games, "W"),
		countOf(games, "L"),
		countOf(games, "T"),
	),
	note,
});

const differentialItem = (games: Played[], note: string): StatItem => {
	const margin = games.reduce((sum, game) => sum + marginOf(game), 0);
	return {
		label: copy.leagueDashboard.form.differential,
		value: (
			<Text tone={margin < 0 ? "alert" : undefined}>{signed(margin, 0)}</Text>
		),
		note,
	};
};

const figures = (games: Played[]): StatItem[] => {
	const note = fill(copy.leagueDashboard.form.lastGames, { n: games.length });
	return [recordItem(games, note), differentialItem(games, note)];
};

const boxScoreUrl = (tid: number, season: number, game: Played) =>
	helpers.leagueUrl(["game_log", teamSlug(tid), season, game.gid]);

const rosterUrl = (opp: TeamInfo | undefined, tid: number) =>
	opp ? helpers.leagueUrl(["roster", `${opp.abbrev}_${tid}`]) : undefined;

const FORM = copy.leagueDashboard.form;

const OpponentCell = ({ game }: { game: Played }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const opp = teamInfoCache[game.oppTid];
	return (
		<Cluster gap="xs">
			{game.home ? null : <Text tone="muted">{copy.gameShared.at}</Text>}
			<TeamLabel
				team={markOfInfo(opp)}
				name={opp ? `${opp.region} ${opp.name}` : ""}
				href={rosterUrl(opp, game.oppTid)}
			/>
		</Cluster>
	);
};

// The widest margin of these games fills one side, so the rows compare with each other
const MarginCell = ({ margin, max }: { margin: number; max: number }) => (
	<Cluster gap="sm" nowrap>
		<DivergingBar value={margin} max={max} tone="result" />
		{signed(margin, 0)}
	</Cluster>
);

const ResultCell = ({ game }: { game: Played }) => {
	const { userTid, season } = useLocal(["userTid", "season"]);
	return (
		<Cluster gap="xs" nowrap>
			<OutcomeLetter outcome={game.result.outcome} />
			<a href={boxScoreUrl(userTid, season, game)}>
				{scoreText(game.result.pts, game.result.oppPts)}
			</a>
		</Cluster>
	);
};

const columnsFor = (max: number): Column<Played>[] => [
	{
		key: "week",
		label: FORM.columns.week,
		align: "left",
		cell: (game) => <Text tone="muted">{weekText(game)}</Text>,
	},
	{
		key: "opponent",
		label: FORM.columns.opponent,
		align: "left",
		fill: true,
		cell: (game) => <OpponentCell game={game} />,
	},
	{
		key: "margin",
		label: FORM.columns.margin,
		align: "left",
		cell: (game) => <MarginCell margin={marginOf(game)} max={max} />,
	},
	{
		key: "result",
		label: FORM.columns.result,
		align: "left",
		cell: (game) => <ResultCell game={game} />,
	},
];

// Most recent first, one row per game, the margin drawn either side of zero in the row itself
const GameList = ({ games }: { games: Played[] }) => {
	const max = Math.max(...games.map((game) => Math.abs(marginOf(game))));
	return (
		<Table
			dense
			columns={columnsFor(max)}
			rows={games.toReversed()}
			rowKey={(game) => game.gid}
		/>
	);
};

const RecentBody = ({ games }: { games: Played[] }) => (
	<>
		<StatGrid items={figures(games)} />
		<GameList games={games} />
	</>
);

export const hasRecentGames = (summary: ScheduleSummary) =>
	lastGames(summary).length > 0;

// How the team has played lately: the record and point differential over the last games, then the games themselves
export const RecentForm = ({ summary }: { summary: ScheduleSummary }) => {
	const games = lastGames(summary);
	return (
		<Panel
			title={copy.leagueDashboard.form.title}
			actions={
				<TextLink href={helpers.leagueUrl(["schedule"])}>
					{copy.schedule.title}
				</TextLink>
			}
		>
			{games.length === 0 ? (
				<EmptyState>{copy.leagueDashboard.form.empty}</EmptyState>
			) : (
				<RecentBody games={games} />
			)}
		</Panel>
	);
};
