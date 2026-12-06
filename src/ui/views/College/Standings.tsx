import { signed } from "@fne/kernel";
import {
	Table,
	Grid,
	Panel,
	Text,
	recordText,
	trendOf,
	type Column,
	type TextTone,
} from "@fne/ui";
import { ProgramLabel } from "./Parts.tsx";
import { copy } from "../../copy.ts";
import type { BodyOf } from "./model.ts";

type Standings = BodyOf<"standings">;
type Group = Standings["groups"][number];
type Row = Group["teams"][number] & { division: string };

const DIFF_DIGITS = 1;

const TREND_TONE: Record<ReturnType<typeof trendOf>, TextTone | undefined> = {
	better: "better",
	worse: "worse",
	neutral: undefined,
};

const perGame = (row: Pick<Row, "won" | "lost" | "pf" | "pa">) => {
	const games = row.won + row.lost;
	return games === 0 ? 0 : (row.pf - row.pa) / games;
};

const text = copy.college.standings;

const RANK_COLUMN: Column<Row> = {
	key: "rank",
	label: text.rank.label,
	tip: text.rank.tip,
	cell: (row) => row.rank,
};

// Points for and against add little once the difference per game is shown, and leaving them out keeps two conferences side by side
const COLUMNS: Column<Row>[] = [
	{
		key: "program",
		label: text.program,
		align: "left",
		cell: (row) => <ProgramLabel program={row} />,
	},
	{
		key: "conf",
		label: text.conf.label,
		tip: text.conf.tip,
		cell: (row) => recordText(row.confWon, row.confLost),
	},
	{
		key: "overall",
		label: text.overall,
		cell: (row) => recordText(row.won, row.lost),
	},
	{
		key: "diff",
		label: text.diff.label,
		tip: text.diff.tip,
		cell: (row) => (
			<Text tone={TREND_TONE[trendOf(perGame(row))]}>
				{signed(perGame(row), DIFF_DIGITS)}
			</Text>
		),
	},
];

// Before the first poll nobody is ranked, so the column only appears once someone in the conference is
const columnsFor = (rows: Row[]) =>
	rows.some((row) => row.rank !== undefined)
		? [RANK_COLUMN, ...COLUMNS]
		: COLUMNS;

const conferencesOf = (groups: Group[]) => {
	const tables = new Map<string, Row[]>();
	for (const { conference, division, teams } of groups) {
		const rows = teams.map((team) => ({ ...team, division }));
		tables.set(conference, [...(tables.get(conference) ?? []), ...rows]);
	}
	return [...tables];
};

export const StandingsTab = ({ body }: { body: Standings }) => (
	<Grid>
		{conferencesOf(body.groups).map(([conference, rows]) => (
			<Panel key={conference} title={conference} span={6} flush>
				<Table
					columns={columnsFor(rows)}
					rows={rows}
					dense
					rowKey={(row) => row.ctid}
					groupOf={(row) => ({ key: row.division, label: row.division })}
				/>
			</Panel>
		))}
	</Grid>
);
