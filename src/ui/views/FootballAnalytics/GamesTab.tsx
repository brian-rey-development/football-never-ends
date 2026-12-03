import { pct } from "@fne/kernel";
import {
	ONE_SCORE_MARGIN,
	type FootballAnalytics,
	type GameDetail,
	type GameDrive,
	type GameRow,
	type GamesTabData,
	type GameStat,
} from "@fne/football";
import { Table, EmptyState, Panel, StatGrid, type Column } from "@fne/ui";
import { Lines } from "@fne/ui";
import { WinProbability } from "../../components/domain/WinProbability.tsx";
import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { detailUrl, fmt, teamUrl } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const WEEK_HEIGHT = 240;
const WP_HEIGHT = 320;
const COMEBACK = "25%";
const BLOWN = "75%";

const OUTCOME_CLASS = { W: "ds-win", L: "ds-loss", T: "ds-label" } as const;

const percent = (v: number | undefined) => (v === undefined ? "" : pct(v));

const gameUrl = (data: FootballAnalytics, gid: number) =>
	detailUrl("games", data.team, data.season, gid);

const matchup = (row: GameRow) =>
	fill(copy.footballAnalytics.games.matchup, {
		where: row.home
			? copy.footballAnalytics.games.home
			: copy.footballAnalytics.games.away,
		opponent: row.opponent.abbrev,
	});

const gameLine = (row: GameRow) =>
	fill(copy.footballAnalytics.games.gameLine, {
		week: row.week,
		matchup: matchup(row),
		result: row.result,
		score: row.score,
	});

const Control = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: GamesTabData;
}) => (
	<Panel span={4} title={copy.footballAnalytics.games.control.title}>
		<StatGrid
			columns={1}
			items={[
				{
					label: copy.footballAnalytics.games.control.oneScore,
					value: tab.control.oneScore,
					note: fill(copy.footballAnalytics.games.control.oneScoreNote, {
						margin: ONE_SCORE_MARGIN,
					}),
				},
				{
					label: copy.footballAnalytics.games.control.comebacks,
					value: tab.control.comebacks,
					note: fill(copy.footballAnalytics.games.control.comebacksNote, {
						team: data.team.abbrev,
						pct: COMEBACK,
					}),
				},
				{
					label: copy.footballAnalytics.games.control.blown,
					value: tab.control.blown,
					note: fill(copy.footballAnalytics.games.control.blownNote, {
						team: data.team.abbrev,
						pct: BLOWN,
					}),
				},
			]}
		/>
	</Panel>
);

type WpRow = GamesTabData["games"][number];

const wpTip = (row: WpRow | undefined) => (row ? gameLine(row) : "");

const WpLines = ({
	data,
	rows,
}: {
	data: FootballAnalytics;
	rows: WpRow[];
}) => (
	<Lines
		height={WEEK_HEIGHT}
		label={copy.footballAnalytics.games.weekly.label}
		format={percent}
		x={rows.map((row) => ({
			key: row.gid,
			label: String(row.week),
			sub: row.result,
			subClass: OUTCOME_CLASS[row.result],
		}))}
		series={[
			{
				key: "wp",
				label: data.team.abbrev,
				tone: "accent",
				values: rows.map((r) => r.avgWp),
			},
		]}
		tip={(i) => wpTip(rows[i])}
		onPick={(i) => {
			const row = rows[i];
			if (row) {
				void realtimeUpdate([], gameUrl(data, row.gid));
			}
		}}
	/>
);

const WeeklyWp = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: GamesTabData;
}) => {
	const rows = tab.games.filter((row) => row.avgWp !== undefined);
	return (
		<Panel
			span={8}
			title={copy.terms.winProbability.label}
			meta={copy.footballAnalytics.games.weekly.meta}
			tip={copy.footballAnalytics.games.weekly.tip}
		>
			{rows.length === 0 ? (
				<EmptyState>{copy.footballAnalytics.games.weekly.notSaved}</EmptyState>
			) : (
				<WpLines data={data} rows={rows} />
			)}
		</Panel>
	);
};

const gameColumns = (data: FootballAnalytics): Column<GameRow>[] => [
	{
		key: "week",
		label: copy.terms.week.label,
		align: "left",
		cell: (row) => (
			<a href={gameUrl(data, row.gid)}>
				{fill(copy.footballAnalytics.games.weekLink, { week: row.week })}
			</a>
		),
	},
	{
		key: "opp",
		label: copy.terms.opponent.label,
		align: "left",
		cell: (row) => (
			<>
				{row.home
					? `${copy.footballAnalytics.games.home} `
					: `${copy.footballAnalytics.games.away} `}
				<a href={teamUrl("games", row.opponent, data.season)}>
					{row.opponent.region}
				</a>
			</>
		),
	},
	{
		key: "result",
		label: copy.terms.result.label,
		align: "left",
		cell: (row) =>
			fill(copy.footballAnalytics.games.resultScore, {
				result: row.result,
				score: row.score,
			}),
	},
	{
		key: "avg",
		label: copy.footballAnalytics.games.columns.avg,
		tip: copy.footballAnalytics.games.columns.avgTip,
		cell: (row) => percent(row.avgWp),
	},
	{
		key: "low",
		label: copy.footballAnalytics.games.columns.low,
		tip: copy.footballAnalytics.games.columns.lowTip,
		cell: (row) => percent(row.low),
	},
	{
		key: "high",
		label: copy.footballAnalytics.games.columns.high,
		tip: copy.footballAnalytics.games.columns.highTip,
		cell: (row) => percent(row.high),
	},
	{
		key: "swing",
		label: copy.footballAnalytics.games.columns.swing,
		tip: copy.footballAnalytics.games.columns.swingTip,
		cell: (row) => percent(row.swing),
	},
];

const GameList = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: GamesTabData;
}) => (
	<Panel
		span={12}
		title={copy.footballAnalytics.games.regularSeasonGames}
		flush
	>
		<Table
			rows={tab.games}
			rowKey={(row) => row.gid}
			columns={gameColumns(data)}
			isSubject={(row) => row.gid === tab.game?.row.gid}
			dense
		/>
	</Panel>
);

const boxScoreUrl = (data: FootballAnalytics, gid: number) =>
	helpers.leagueUrl([
		"game_log",
		`${data.team.abbrev}_${data.team.tid}`,
		data.season,
		gid,
	]);

const gameTitle = (game: GameDetail) => gameLine(game.row);

const WpPanel = ({
	data,
	game,
}: {
	data: FootballAnalytics;
	game: GameDetail;
}) => (
	<Panel
		span={8}
		title={gameTitle(game)}
		meta={
			<a href={boxScoreUrl(data, game.row.gid)}>
				{copy.footballAnalytics.games.boxScore}
			</a>
		}
		tip={copy.footballAnalytics.games.wp.tip}
	>
		{game.wp ? (
			<WinProbability
				values={game.wp}
				team={data.team.abbrev}
				height={WP_HEIGHT}
				label={copy.footballAnalytics.games.wp.label}
			/>
		) : (
			<EmptyState>{copy.footballAnalytics.games.wp.notSaved}</EmptyState>
		)}
	</Panel>
);

const StatsPanel = ({
	data,
	game,
}: {
	data: FootballAnalytics;
	game: GameDetail;
}) => (
	<Panel span={4} title={copy.footballAnalytics.games.stats.title} flush>
		<Table
			rows={game.stats}
			rowKey={(row) => row.key}
			columns={[
				{
					key: "label",
					label: copy.footballAnalytics.games.stats.stat,
					align: "left",
					cell: (row: GameStat) => row.label,
				},
				{
					key: "own",
					label: data.team.abbrev,
					cell: (row: GameStat) => fmt(row.own, row.format, row.key),
				},
				{
					key: "opp",
					label: game.row.opponent.abbrev,
					cell: (row: GameStat) => fmt(row.opp, row.format, row.key),
				},
			]}
			dense
		/>
	</Panel>
);

const driveColumns = (
	data: FootballAnalytics,
	game: GameDetail,
): Column<GameDrive>[] => [
	{
		key: "n",
		label: copy.footballAnalytics.games.drives.number,
		align: "left",
		cell: (row) => row.n,
	},
	{
		key: "team",
		label: copy.footballAnalytics.games.drives.offense,
		align: "left",
		cell: (row) => (row.own ? data.team.abbrev : game.row.opponent.abbrev),
	},
	{
		key: "start",
		label: copy.footballAnalytics.games.drives.start,
		align: "left",
		cell: (row) => row.start,
	},
	{
		key: "plays",
		label: copy.footballAnalytics.games.drives.plays,
		cell: (row) => row.plays,
	},
	{
		key: "yards",
		label: copy.footballAnalytics.games.drives.yards,
		cell: (row) => row.yards,
	},
	{
		key: "time",
		label: copy.footballAnalytics.games.drives.time,
		cell: (row) => row.time,
	},
	{
		key: "result",
		label: copy.terms.result.label,
		align: "left",
		cell: (row) => row.result,
	},
];

const DrivesPanel = ({
	data,
	game,
}: {
	data: FootballAnalytics;
	game: GameDetail;
}) => (
	<Panel span={12} title={copy.footballAnalytics.games.drives.title} flush>
		<Table
			rows={game.drives}
			rowKey={(row) => row.n}
			columns={driveColumns(data, game)}
			dense
		/>
	</Panel>
);

export const GamesTab = ({
	data,
	games,
}: {
	data: FootballAnalytics;
	games: GamesTabData;
}) => (
	<>
		<Control data={data} tab={games} />
		<WeeklyWp data={data} tab={games} />
		{games.game ? (
			<>
				<WpPanel data={data} game={games.game} />
				<StatsPanel data={data} game={games.game} />
				{games.game.drives.length > 0 ? (
					<DrivesPanel data={data} game={games.game} />
				) : null}
			</>
		) : null}
		<GameList data={data} tab={games} />
	</>
);
