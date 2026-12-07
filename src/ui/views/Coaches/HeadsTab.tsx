import type { View } from "@fne/contract";
import {
	Panel,
	Table,
	Text,
	TextLink,
	usePages,
	useColumnSort,
	type Column,
} from "@fne/ui";
import { TeamCell } from "../../components/Cells.tsx";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { helpers } from "../../util/helpers.ts";
import { PersonLabel } from "../../components/PersonLabel.tsx";
import { CoachFace } from "../Coach/CoachFace.tsx";
import { jobRecordText, winPct } from "../Coach/labels.ts";
import { gradeColumns, SchemeCell } from "./columns.tsx";
import { matches } from "./search.ts";

type Row = View<"coaches">["heads"][number];

const TEXT = copy.coaches;
const COLUMNS = TEXT.columns;
const PAGE_SIZE = 50;

const CoachName = ({ row }: { row: Row }) =>
	row.coach ? (
		<PersonLabel
			face={
				<CoachFace
					person={{ ...row.coach, born: { year: row.coach.born } }}
					tid={row.tid}
					frame="md"
				/>
			}
		>
			<TextLink href={helpers.leagueUrl(["coach", row.coach.eid])}>
				{fullName(row.coach)}
			</TextLink>
			{row.coach.since === undefined ? null : (
				<Text tone="sub">
					{fill(TEXT.heads.since, { season: row.coach.since })}
				</Text>
			)}
		</PersonLabel>
	) : (
		<Text tone="sub">{TEXT.heads.vacant}</Text>
	);

const COLUMN_LIST: Column<Row>[] = [
	{
		key: "team",
		label: COLUMNS.team,
		align: "left",
		cell: (row) => <TeamCell tid={row.tid} name={{ text: row.name }} />,
		sortValue: (row) => `${row.region} ${row.name}`,
		ascendingFirst: true,
	},
	{
		key: "coach",
		label: COLUMNS.coach,
		align: "left",
		cell: (row) => <CoachName row={row} />,
		sortValue: (row) =>
			row.coach && `${row.coach.lastName} ${row.coach.firstName}`,
		ascendingFirst: true,
	},
	{
		key: "record",
		label: COLUMNS.record,
		tip: COLUMNS.recordTip,
		cell: (row) => row.coach && jobRecordText(row.coach.job),
		sortValue: (row) => row.coach && winPct(row.coach.job),
	},
	{
		key: "scheme",
		label: COLUMNS.scheme,
		align: "left",
		cell: (row) => row.coach && <SchemeCell scheme={row.coach.scheme} />,
		sortValue: (row) => row.coach?.scheme.offense,
		ascendingFirst: true,
	},
	...gradeColumns<Row>((row) => row.coach?.grades),
];

const searchText = (row: Row) =>
	`${row.region} ${row.name} ${row.coach ? fullName(row.coach) : ""}`;

export const HeadsTab = ({
	heads,
	userTid,
	query,
}: View<"coaches"> & { query: string }) => {
	const matching = heads.filter((row) => matches(searchText(row), query));
	const { sort, rows } = useColumnSort(
		matching,
		COLUMN_LIST,
		{ key: "team", dir: "asc" },
		"heads",
	);
	const { shown, pager } = usePages(rows, PAGE_SIZE, query, "heads");
	return (
		<Panel
			title={TEXT.heads.panelTitle}
			sub={fill(TEXT.heads.count, { count: matching.length })}
			flush={matching.length > 0}
		>
			<Table
				columns={COLUMN_LIST}
				rows={shown}
				rowKey={(row) => row.tid}
				isSubject={(row) => row.tid === userTid}
				sort={sort}
				empty={heads.length === 0 ? TEXT.heads.empty : TEXT.heads.noMatch}
			/>
			{pager}
		</Panel>
	);
};
