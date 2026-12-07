import type {
	FootballAnalytics,
	GameDetail as Detail,
	GameDrive,
	GameStat,
} from "@fne/football";
import { EmptyState, Grid, Panel, Table, type Column } from "@fne/ui";
import { WinProbability } from "../../components/domain/WinProbability.tsx";
import { helpers } from "../../util/helpers.ts";
import { fmt } from "./format.ts";
import { gameLine } from "./gamesModel.ts";
import { copy } from "../../copy.ts";

const TEXT = copy.footballAnalytics.games;
const WP_HEIGHT = 320;

type Props = { data: FootballAnalytics; game: Detail };

const boxScoreUrl = (data: FootballAnalytics, gid: number) =>
	helpers.leagueUrl([
		"game_log",
		`${data.team.abbrev}_${data.team.tid}`,
		data.season,
		gid,
	]);

const WpPanel = ({ data, game }: Props) => (
	<Panel
		span={8}
		title={gameLine(game.row)}
		meta={<a href={boxScoreUrl(data, game.row.gid)}>{TEXT.boxScore}</a>}
		tip={TEXT.wp.tip}
	>
		{game.wp ? (
			<WinProbability
				values={game.wp}
				team={data.team.abbrev}
				height={WP_HEIGHT}
				label={TEXT.wp.label}
			/>
		) : (
			<EmptyState>{TEXT.wp.notSaved}</EmptyState>
		)}
	</Panel>
);

const statColumns = ({ data, game }: Props): Column<GameStat>[] => [
	{
		key: "label",
		label: TEXT.stats.stat,
		align: "left",
		fill: true,
		cell: (row) => row.label,
	},
	{
		key: "own",
		label: data.team.abbrev,
		cell: (row) => fmt(row.own, row.format, row.key),
	},
	{
		key: "opp",
		label: game.row.opponent.abbrev,
		cell: (row) => fmt(row.opp, row.format, row.key),
	},
];

const StatsPanel = (props: Props) => (
	<Panel span={4} title={TEXT.stats.title} flush>
		<Table
			rows={props.game.stats}
			rowKey={(row) => row.key}
			columns={statColumns(props)}
			dense
		/>
	</Panel>
);

const D = TEXT.drives;

const driveColumns = ({ data, game }: Props): Column<GameDrive>[] => [
	{ key: "n", label: D.number, align: "left", cell: (row) => row.n },
	{
		key: "team",
		label: D.offense,
		align: "left",
		cell: (row) => (row.own ? data.team.abbrev : game.row.opponent.abbrev),
	},
	{ key: "start", label: D.start, align: "left", cell: (row) => row.start },
	{ key: "plays", label: D.plays, cell: (row) => row.plays },
	{ key: "yards", label: D.yards, cell: (row) => row.yards },
	{ key: "time", label: D.time, cell: (row) => row.time },
	{
		key: "result",
		label: copy.terms.result.label,
		align: "left",
		fill: true,
		cell: (row) => row.result,
	},
];

const DrivesPanel = (props: Props) => (
	<Panel span={12} title={D.title} flush>
		<Table
			rows={props.game.drives}
			rowKey={(row) => row.n}
			columns={driveColumns(props)}
			dense
		/>
	</Panel>
);

// One game opened from the list: how its win probability moved snap by snap, the team stats beside it and every drive under them
export const GameDetail = (props: Props) => (
	<Grid>
		<WpPanel {...props} />
		<StatsPanel {...props} />
		{props.game.drives.length > 0 ? <DrivesPanel {...props} /> : null}
	</Grid>
);
