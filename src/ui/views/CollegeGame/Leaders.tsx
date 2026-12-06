import { Panel, Table, TeamMark, Text, TextLink, type Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { markOf } from "../College/model.ts";
import {
	leaderOf,
	n,
	type BoxPlayer,
	type Game,
	type Leader,
	type LeaderKind,
} from "./model.ts";

const L = copy.college.box.leaders;
const KINDS: LeaderKind[] = ["passing", "rushing", "receiving"];
const SEPARATOR = ", ";

const td = (count: number) => (count > 0 ? [fill(L.td, { n: count })] : []);

const DETAIL: Record<LeaderKind, (s: BoxPlayer["stats"]) => string[]> = {
	passing: (s) => [...td(n(s, "pssTD")), `${n(s, "pssCmp")}/${n(s, "pss")}`],
	rushing: (s) => [fill(L.carries, { n: n(s, "rus") }), ...td(n(s, "rusTD"))],
	receiving: (s) => [
		fill(L.receptions, { n: n(s, "rec") }),
		...td(n(s, "recTD")),
	],
};

type Row = { kind: LeaderKind; leader: Leader | undefined };

const PlayerCell = ({ game, row }: { game: Game; row: Row }) => {
	const { leader, kind } = row;
	if (!leader) {
		return <Text tone="muted">{L.none}</Text>;
	}
	return (
		<>
			<TeamMark team={markOf(game[leader.side].abbrev)} size="sm" />{" "}
			<TextLink href={helpers.leagueUrl(["college_player", leader.player.pid])}>
				{leader.player.name}
			</TextLink>
			<Text tone="sub">
				{DETAIL[kind](leader.player.stats).join(SEPARATOR)}
			</Text>
		</>
	);
};

const columnsOf = (game: Game): Column<Row>[] => [
	{
		key: "kind",
		label: L.columns.category,
		align: "left",
		cell: (row) => L[row.kind],
	},
	{
		key: "player",
		label: L.columns.player,
		align: "left",
		fill: true,
		cell: (row) => <PlayerCell game={game} row={row} />,
	},
	{
		key: "yards",
		label: L.columns.yards,
		cell: (row) => row.leader?.yards ?? "",
	},
];

// The best passer, rusher and receiver of the game, whichever team they played for
export const GameLeaders = ({ game }: { game: Game }) => (
	<Panel title={L.title} span={5} flush>
		<Table
			dense
			columns={columnsOf(game)}
			rows={KINDS.map((kind) => ({ kind, leader: leaderOf(game, kind) }))}
			rowKey={(row) => row.kind}
		/>
	</Panel>
);
