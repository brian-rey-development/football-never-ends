import { useState } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	Panel,
	Table,
	Text,
	TextLink,
	useColumnSort,
	usePages,
	type Column,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { helpers } from "../../util/helpers.ts";
import { PersonLabel } from "../../components/PersonLabel.tsx";
import { CoachFace } from "../Coach/CoachFace.tsx";
import { BACKGROUND_LABEL, jobRecordText, winPct } from "../Coach/labels.ts";
import { gradeColumns, SchemeCell } from "./columns.tsx";
import { HireDialog } from "./HireDialog.tsx";
import { matches } from "./search.ts";

type Props = View<"coaches">;
type Row = Props["available"][number];

const TEXT = copy.coaches;
const COLUMNS = TEXT.columns;
const PAGE_SIZE = 50;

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
		<TextLink href={helpers.leagueUrl(["coach", row.eid])}>
			{fullName(row)}
		</TextLink>
		<Text tone="sub">{BACKGROUND_LABEL[row.background]}</Text>
	</PersonLabel>
);

// The seasons behind a record say how sharp the grades beside it are
const Seasons = ({ count }: { count: number }) =>
	count === 0 ? null : (
		<Text tone="sub">
			{count === 1
				? TEXT.available.oneSeason
				: fill(TEXT.available.seasons, { seasons: count })}
		</Text>
	);

// The pro record on top and the college one under it, so the grades have room beside them
const RecordCell = ({ row: { pro, college } }: { row: Row }) => (
	<>
		{jobRecordText(pro)}
		<Seasons count={pro.seasons} />
		{college.seasons === 0 ? null : (
			<Text tone="sub">
				{fill(TEXT.available.college, {
					record: jobRecordText({ tied: 0, ...college }),
				})}
			</Text>
		)}
		<Seasons count={college.seasons} />
	</>
);

// Anyone with pro games sorts above the coaches who only have a college record
const recordSortValue = ({ pro, college }: Row) => {
	const proPct = winPct(pro);
	return proPct === undefined ? winPct({ ...college, tied: 0 }) : 1 + proPct;
};

const baseColumns: Column<Row>[] = [
	{
		key: "coach",
		label: copy.staffTerms.role.coach,
		align: "left",
		wrap: true,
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
	...gradeColumns<Row>("coach", (row) => row.grades),
	{
		key: "record",
		label: COLUMNS.record,
		tip: TEXT.available.recordTip,
		cell: (row) => <RecordCell row={row} />,
		sortValue: recordSortValue,
	},
];

// The way out of a blocked hire sits once on the panel, since a link on every row would push the table past the screen
const staffLink = (
	<TextLink href={helpers.leagueUrl(["staff"])}>
		{TEXT.available.blockedFix}
	</TextLink>
);

const searchText = (row: Row) =>
	`${fullName(row)} ${BACKGROUND_LABEL[row.background]}`;

export const AvailableTab = ({
	available,
	canHire,
	userTid,
	query,
}: Props & { query: string }) => {
	const [pick, setPick] = useState<Row>();
	const matching = available.filter((row) => matches(searchText(row), query));
	const { sort, rows } = useColumnSort(
		matching,
		baseColumns,
		{ key: "development", dir: "asc" },
		"available",
	);
	const { shown, pager } = usePages(rows, PAGE_SIZE, query, "available");
	return (
		<>
			<Panel
				title={TEXT.available.panelTitle}
				sub={fill(TEXT.available.count, { count: matching.length })}
				flush={matching.length > 0}
				actions={userTid === undefined || canHire ? undefined : staffLink}
			>
				<Table
					columns={baseColumns}
					rows={shown}
					rowKey={(row) => row.eid}
					sort={sort}
					empty={
						available.length === 0
							? TEXT.available.empty
							: TEXT.available.noMatch
					}
					rowActions={
						userTid === undefined
							? undefined
							: (row) => (
									<Button
										variant="quiet"
										disabled={!canHire}
										reason={TEXT.available.blocked}
										onClick={() => setPick(row)}
									>
										{TEXT.hire.button}
									</Button>
								)
					}
				/>
				{pager}
			</Panel>
			<HireDialog
				coach={pick}
				userTid={userTid}
				onClose={() => setPick(undefined)}
			/>
		</>
	);
};
