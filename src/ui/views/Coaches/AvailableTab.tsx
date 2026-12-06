import { useState } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	Table,
	Panel,
	TextLink,
	useColumnSort,
	type Column,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { helpers } from "../../util/helpers.ts";
import { PersonLabel } from "../../components/PersonLabel.tsx";
import { CoachFace } from "../Coach/CoachFace.tsx";
import {
	BACKGROUND_LABEL,
	jobRecordText,
	seasonsText,
	winPct,
} from "../Coach/labels.ts";
import { gradeColumns, SchemeCell } from "./columns.tsx";
import { HireDialog } from "./HireDialog.tsx";

type Props = View<"coaches">;
type Row = Props["available"][number];

const TEXT = copy.coaches;
const COLUMNS = TEXT.columns;

const CoachName = ({ row }: { row: Row }) => (
	<PersonLabel
		face={
			<CoachFace
				person={{ ...row, born: { year: 0 } }}
				tid={undefined}
				frame="md"
			/>
		}
	>
		<a href={helpers.leagueUrl(["coach", row.eid])}>{fullName(row)}</a>
		<Text tone="sub">{BACKGROUND_LABEL[row.background]}</Text>
	</PersonLabel>
);

const recordCell = (record: {
	won: number;
	lost: number;
	tied?: number;
	seasons: number;
}) =>
	record.seasons === 0 ? (
		TEXT.none
	) : (
		<>
			{jobRecordText({ tied: 0, ...record })}
			<Text tone="sub">{seasonsText(record.seasons)}</Text>
		</>
	);

const baseColumns: Column<Row>[] = [
	{
		key: "coach",
		label: COLUMNS.coach,
		align: "left",
		cell: (row) => <CoachName row={row} />,
		sortValue: (row) => `${row.lastName} ${row.firstName}`,
		ascendingFirst: true,
	},
	{
		key: "age",
		label: COLUMNS.age,
		cell: (row) => row.age,
		sortValue: (row) => row.age,
		ascendingFirst: true,
	},
	{
		key: "scheme",
		label: COLUMNS.scheme,
		align: "left",
		cell: (row) => <SchemeCell scheme={row.scheme} />,
		sortValue: (row) => row.scheme.offense,
		ascendingFirst: true,
	},
	...gradeColumns<Row>((row) => row.grades),
	{
		key: "pro",
		label: COLUMNS.pro,
		cell: (row) => recordCell(row.pro),
		sortValue: (row) => winPct(row.pro),
	},
	{
		key: "college",
		label: COLUMNS.college,
		cell: (row) => recordCell(row.college),
		sortValue: (row) => winPct({ ...row.college, tied: 0 }),
	},
];

const hireColumn = (onHire: (row: Row) => void): Column<Row> => ({
	key: "hire",
	label: COLUMNS.hire,
	align: "left",
	cell: (row) => (
		<Button onClick={() => onHire(row)}>{TEXT.hire.button}</Button>
	),
});

const Occupied = () => (
	<Text tone="sub" as="p">
		{TEXT.available.occupiedBefore}{" "}
		<TextLink href={helpers.leagueUrl(["staff"])}>
			{TEXT.available.occupiedLink}
		</TextLink>
	</Text>
);

export const AvailableTab = ({ available, canHire, userTid }: Props) => {
	const [pick, setPick] = useState<Row>();
	const columns = canHire ? [...baseColumns, hireColumn(setPick)] : baseColumns;
	const { sort, rows } = useColumnSort(available, columns, {
		key: "development",
		dir: "asc",
	});
	return (
		<>
			{!canHire && userTid !== undefined ? <Occupied /> : null}
			<Panel title={TEXT.available.panelTitle} flush={available.length > 0}>
				<Table
					columns={columns}
					rows={rows}
					rowKey={(row) => row.eid}
					sort={sort}
					empty={TEXT.available.empty}
				/>
			</Panel>
			<HireDialog
				coach={pick}
				userTid={userTid}
				onClose={() => setPick(undefined)}
			/>
		</>
	);
};
