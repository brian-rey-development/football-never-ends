import type { View } from "@fne/contract";
import { Table, Panel, useColumnSort, type Column, Text } from "@fne/ui";
import { TeamCell } from "../../components/Cells.tsx";
import { copy } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { helpers } from "../../util/helpers.ts";
import { PersonLabel } from "../../components/PersonLabel.tsx";
import { CoachFace } from "../Coach/CoachFace.tsx";
import { jobRecordText, winPct } from "../Coach/labels.ts";
import { gradeColumns, SchemeCell } from "./columns.tsx";

type Row = View<"coaches">["heads"][number];

const TEXT = copy.coaches;
const COLUMNS = TEXT.columns;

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
			<a href={helpers.leagueUrl(["coach", row.coach.eid])}>
				{fullName(row.coach)}
			</a>
		</PersonLabel>
	) : (
		<Text tone="sub">{TEXT.heads.vacant}</Text>
	);

const COLUMN_LIST: Column<Row>[] = [
	{
		key: "team",
		label: COLUMNS.team,
		align: "left",
		cell: (row) => <TeamCell tid={row.tid} />,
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
		key: "since",
		label: COLUMNS.since,
		cell: (row) => row.coach?.since,
		sortValue: (row) => row.coach?.since,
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

export const HeadsTab = ({ heads, userTid }: View<"coaches">) => {
	const { sort, rows } = useColumnSort(heads, COLUMN_LIST, {
		key: "team",
		dir: "asc",
	});
	return (
		<Panel title={TEXT.heads.panelTitle} flush={heads.length > 0}>
			<Table
				columns={COLUMN_LIST}
				rows={rows}
				rowKey={(row) => row.tid}
				isSubject={(row) => row.tid === userTid}
				sort={sort}
				empty={TEXT.heads.empty}
			/>
		</Panel>
	);
};
