import { Table, TeamLabel, type Column, VisuallyHidden, Text } from "@fne/ui";
import type { Program } from "../../../common/collegeWireTypes.ts";
import { copy, fill } from "../../copy.ts";
import {
	gameHref,
	markOf,
	programHref,
	type GameLine,
	type Side,
} from "./model.ts";

const text = copy.college.games;

export const ProgramLabel = ({ program }: { program: Program }) => (
	<TeamLabel
		team={markOf(program.abbrev)}
		name={program.name}
		href={programHref(program.abbrev)}
	/>
);

const RankedLabel = ({ side, won }: { side: Side; won: boolean }) => {
	const label = <ProgramLabel program={side} />;
	return (
		<>
			{won ? <strong>{label}</strong> : label}
			{side.rank === undefined ? null : (
				<Text tone="muted">
					<span className="col-full">
						{` ${fill(text.rankFull, { rank: side.rank })}`}
					</span>
					<span className="col-brief">
						{` ${fill(text.rankShort, { rank: side.rank })}`}
					</span>
				</Text>
			)}
		</>
	);
};

const beats = (side: Side, other: Side) =>
	side.pts !== undefined && side.pts > (other.pts ?? 0);

const Points = ({ side, other }: { side: Side; other: Side }) => {
	if (side.pts === undefined) {
		return null;
	}
	return beats(side, other) ? <strong>{side.pts}</strong> : side.pts;
};

type PostGame = GameLine & { week: number };

const sideColumns = (): Column<PostGame>[] => [
	{
		key: "away",
		label: text.visitor,
		align: "left",
		cell: (row) => (
			<RankedLabel side={row.away} won={beats(row.away, row.home)} />
		),
	},
	{
		key: "awayPts",
		label: text.pts,
		cell: (row) => <Points side={row.away} other={row.home} />,
	},
	{
		key: "home",
		label: text.home,
		align: "left",
		cell: (row) => (
			<RankedLabel side={row.home} won={beats(row.home, row.away)} />
		),
	},
	{
		key: "homePts",
		label: text.pts,
		cell: (row) => <Points side={row.home} other={row.away} />,
	},
];

const kindColumn = (): Column<PostGame> => ({
	key: "kind",
	label: text.game,
	align: "left",
	cell: (row) => <Text tone="muted">{row.kind}</Text>,
});

const boxColumn = (season: number): Column<PostGame> => ({
	key: "box",
	label: <VisuallyHidden>{text.box}</VisuallyHidden>,
	align: "left",
	cell: (row) => (
		<a href={gameHref(season, row.week, row.home.abbrev)}>{text.boxLink}</a>
	),
});

const gameKey = (row: PostGame) =>
	`${row.home.ctid}-${row.away.ctid}-${row.kind ?? ""}`;

export const GameTable = ({
	rows,
	season,
}: {
	rows: PostGame[];
	season: number;
}) => (
	<Table
		dense
		columns={[...sideColumns(), kindColumn(), boxColumn(season)]}
		rows={rows}
		rowKey={gameKey}
	/>
);
