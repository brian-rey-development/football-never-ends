import type { View } from "@fne/contract";
import { Table, Panel, useColumnSort, type Column, Text } from "@fne/ui";
import { TeamCell } from "../../components/Cells.tsx";
import { copy, fill } from "../../copy.ts";
import { pctText, resultText, winPct } from "./labels.ts";

type Props = Pick<View<"coach">, "seasons" | "college" | "recordGap">;

type Row = {
	key: string;
	order: number;
	season: string;
	team: { tid: number; season: number } | { program: string };
	won: number;
	lost: number;
	tied: number | undefined;
	playoffs: string | undefined;
};

const COLUMNS = copy.coach.career.columns;

const stintSpan = (start: number, end: number | undefined) =>
	end === undefined
		? fill(copy.coach.career.stintOpen, { start })
		: fill(copy.coach.career.stintSpan, { start, end });

const rowsOf = ({ seasons, college }: Props): Row[] => [
	...seasons.map((row) => ({
		key: `pro-${row.tid}-${row.season}`,
		order: row.season,
		season: String(row.season),
		team: { tid: row.tid, season: row.season },
		won: row.won,
		lost: row.lost,
		tied: row.tied,
		playoffs: resultText(row),
	})),
	...college.map((stint) => ({
		key: `college-${stint.program}-${stint.startSeason}`,
		order: stint.startSeason,
		season: stintSpan(stint.startSeason, stint.endSeason),
		team: { program: stint.program },
		won: stint.won,
		lost: stint.lost,
		tied: undefined,
		playoffs: undefined,
	})),
];

const TeamColumn = ({ row }: { row: Row }) =>
	"tid" in row.team ? (
		<TeamCell tid={row.team.tid} season={row.team.season} />
	) : (
		<>
			{row.team.program}
			<Text tone="sub">{copy.coach.career.college}</Text>
		</>
	);

const COLUMN_LIST: Column<Row>[] = [
	{
		key: "season",
		label: COLUMNS.season,
		align: "left",
		cell: (row) => row.season,
		sortValue: (row) => row.order,
	},
	{
		key: "team",
		label: COLUMNS.team,
		align: "left",
		fill: true,
		cell: (row) => <TeamColumn row={row} />,
	},
	{ key: "won", label: COLUMNS.won, cell: (row) => row.won },
	{ key: "lost", label: COLUMNS.lost, cell: (row) => row.lost },
	{ key: "tied", label: COLUMNS.tied, cell: (row) => row.tied ?? "" },
	{
		key: "pct",
		label: COLUMNS.pct,
		tip: COLUMNS.pctTip,
		cell: (row) => pctText(winPct(row)),
		sortValue: (row) => winPct(row),
	},
	{
		key: "playoffs",
		label: COLUMNS.playoffs,
		align: "left",
		cell: (row) => row.playoffs ?? "",
	},
];

const GapNote = ({ gap }: { gap: NonNullable<Props["recordGap"]> }) => (
	<p className="cp-note">
		{fill(
			gap.until === undefined
				? copy.coach.career.gap
				: copy.coach.career.gapEnded,
			{
				team: gap.team,
				since: gap.since,
				until: gap.until ?? "",
				first: gap.firstSeason,
			},
		)}
	</p>
);

export const CareerTable = (props: Props) => {
	const { sort, rows } = useColumnSort(rowsOf(props), COLUMN_LIST, {
		key: "season",
		dir: "desc",
	});
	return (
		<Panel
			title={copy.coach.career.title}
			span={12}
			flush={rows.length > 0}
			className="cp-career"
		>
			<Table
				columns={COLUMN_LIST}
				rows={rows}
				rowKey={(row) => row.key}
				sort={sort}
				empty={copy.coach.career.empty}
			/>
			{props.recordGap ? <GapNote gap={props.recordGap} /> : null}
		</Panel>
	);
};
