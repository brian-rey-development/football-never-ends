import { PersonLabel } from "../../components/PersonLabel.tsx";
import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import {
	EmptyState,
	Meter,
	Panel,
	Table,
	TextLink,
	type Column,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { copy, fill } from "../../copy.ts";
import type { Props } from "./types.ts";

type Leader = Props["teamLeaders"][number];
type LeagueLeader = Props["leagueLeaders"][number];

const STAT_NAME: Record<string, string> = copy.leagueDashboard.leaders.stats;

const yards = (value: number) => helpers.numberWithCommas(Math.round(value));

const noteOf = (team: Leader, league: LeagueLeader | undefined) => {
	if (!league) {
		return "";
	}
	return team.pid > 0 && league.pid === team.pid
		? copy.leagueDashboard.leaders.leadsLeague
		: fill(copy.leagueDashboard.leaders.leagueLeader, {
				value: yards(league.value),
				abbrev: league.abbrev,
			});
};

const LeaderFace = ({ team }: { team: Leader }) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	return (
		<Avatar
			kind="player"
			face={team.face}
			imgURL={team.imgURL}
			colors={teamInfoCache[userTid]?.colors}
			number={team.jerseyNumber}
			frame="md"
		/>
	);
};

type Row = { team: Leader; league: LeagueLeader | undefined };

const LEADERS = copy.leagueDashboard.leaders;

const COLUMNS: Column<Row>[] = [
	{
		key: "stat",
		label: LEADERS.columns.stat,
		align: "left",
		cell: ({ team }) => STAT_NAME[team.stat] ?? team.stat,
	},
	{
		key: "player",
		label: LEADERS.columns.player,
		align: "left",
		fill: true,
		cell: ({ team }) => (
			<PersonLabel face={<LeaderFace team={team} />}>
				<a href={helpers.leagueUrl(["player", team.pid])}>
					{team.firstNameShort} {team.lastName}
				</a>
			</PersonLabel>
		),
	},
	{
		key: "yards",
		label: LEADERS.columns.yards,
		cell: ({ team }) => yards(team.value),
	},
	{
		key: "bar",
		label: LEADERS.columns.bar,
		align: "left",
		cell: ({ team, league }) => (
			<Meter
				value={team.value}
				domain={[0, Math.max(team.value, league?.value ?? 0)]}
				tone="accent"
			/>
		),
	},
	{
		key: "league",
		label: LEADERS.columns.league,
		align: "left",
		cell: ({ team, league }) => noteOf(team, league),
	},
];

// Before the first snap every leader is a zero, which says nothing, so the panel waits for real numbers
export const hasLeaders = (props: Props) =>
	props.teamLeaders.some((team) => team.value > 0);

const rowsOf = (props: Props): Row[] =>
	props.teamLeaders.map((team) => ({
		team,
		league: props.leagueLeaders.find((l) => l.stat === team.stat),
	}));

export const LeadersPanel = ({ props }: { props: Props }) => (
	<Panel
		title={LEADERS.title}
		flush
		actions={
			<TextLink href={helpers.leagueUrl(["leaders"])}>{LEADERS.link}</TextLink>
		}
	>
		{hasLeaders(props) ? (
			<Table
				dense
				columns={COLUMNS}
				rows={rowsOf(props)}
				rowKey={({ team }) => team.stat}
			/>
		) : (
			<EmptyState>{copy.ds.empty.gamesYet}</EmptyState>
		)}
	</Panel>
);
