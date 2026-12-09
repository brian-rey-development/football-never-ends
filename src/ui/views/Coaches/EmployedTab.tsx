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
import type { StaffRole } from "../../../common/staffSkills.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { helpers } from "../../util/helpers.ts";
import { PersonLabel } from "../../components/PersonLabel.tsx";
import { CoachFace } from "../Coach/CoachFace.tsx";
import { jobRecordText, sideLabels, winPct } from "../Coach/labels.ts";
import { gradeColumns, SchemeCell } from "./columns.tsx";
import { matches } from "./search.ts";

type Row = View<"coaches">["heads"][number];

const TEXT = copy.coaches;
const COLUMNS = TEXT.columns;
const PAGE_SIZE = 50;

const ROWS_OF = { coach: "heads", oc: "ocs", dc: "dcs" } as const;

const CoachName = ({ row, staffRole }: { row: Row; staffRole: StaffRole }) =>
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
					{fill(TEXT.employed.since, { season: row.coach.since })}
				</Text>
			)}
		</PersonLabel>
	) : (
		<Text tone="sub">{TEXT.employed[staffRole].vacant}</Text>
	);

const teamColumn: Column<Row> = {
	key: "team",
	label: COLUMNS.team,
	align: "left",
	cell: (row) => <TeamCell tid={row.tid} name={{ text: row.name }} />,
	sortValue: (row) => `${row.region} ${row.name}`,
	ascendingFirst: true,
};

const coachColumn = (role: StaffRole): Column<Row> => ({
	key: "coach",
	label: copy.staffTerms.role[role],
	align: "left",
	cell: (row) => <CoachName row={row} staffRole={role} />,
	sortValue: (row) =>
		row.coach && `${row.coach.lastName} ${row.coach.firstName}`,
	ascendingFirst: true,
});

// A coordinator has no record of his own, so only the head coach's list shows one
const recordColumn: Column<Row> = {
	key: "record",
	label: COLUMNS.record,
	tip: COLUMNS.recordTip,
	cell: (row) => row.coach && jobRecordText(row.coach.job),
	sortValue: (row) => row.coach && winPct(row.coach.job),
};

const schemeColumn: Column<Row> = {
	key: "scheme",
	label: COLUMNS.scheme,
	align: "left",
	cell: (row) => row.coach && <SchemeCell scheme={row.coach.scheme} />,
	sortValue: (row) => row.coach && sideLabels(row.coach.scheme)[0],
	ascendingFirst: true,
};

const columnsOf = (role: StaffRole): Column<Row>[] => [
	teamColumn,
	coachColumn(role),
	...(role === "coach" ? [recordColumn] : []),
	schemeColumn,
	...gradeColumns<Row>(role, (row) => row.coach?.grades),
];

const searchText = (row: Row) =>
	`${row.region} ${row.name} ${row.coach ? fullName(row.coach) : ""}`;

export const EmployedTab = ({
	staffRole: role,
	query,
	...view
}: View<"coaches"> & { staffRole: StaffRole; query: string }) => {
	const all = view[ROWS_OF[role]];
	const matching = all.filter((row) => matches(searchText(row), query));
	const columns = columnsOf(role);
	const { sort, rows } = useColumnSort(
		matching,
		columns,
		{ key: "team", dir: "asc" },
		role,
	);
	const { shown, pager } = usePages(rows, PAGE_SIZE, query, role);
	const text = TEXT.employed[role];
	return (
		<Panel
			title={text.panelTitle}
			sub={fill(text.count, { count: matching.length })}
			flush={matching.length > 0}
		>
			<Table
				columns={columns}
				rows={shown}
				rowKey={(row) => row.tid}
				isSubject={(row) => row.tid === view.userTid}
				sort={sort}
				empty={all.length === 0 ? TEXT.employed.empty : text.noMatch}
			/>
			{pager}
		</Panel>
	);
};
