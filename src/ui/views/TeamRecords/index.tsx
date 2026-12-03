import { copy } from "../../copy.ts";
import { navigateLeague, teamUrl } from "../../util/links.ts";
import { useState, type ReactNode } from "react";
import {
	CheckboxGroup,
	Table,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	Segmented,
	TeamLabel,
	useColumnSort,
	type Column,
	type SortValue,
	Text,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import {
	BY_TYPES,
	FILTERS,
	isFormer,
	lastText,
	recordText,
	rowName,
	spanText,
	wonAwards,
	type ByType,
	type Filter,
	type RecordRow,
	type RecordsView,
} from "./model.ts";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { EMPTY } from "../../components/domain/empty.ts";

const FORMER = "former";

const goTo = (byType: ByType, filter: Filter) =>
	navigateLeague(["team_records", byType, filter]);

const countCell = (count: number, last: number | undefined): ReactNode =>
	count === 0 ? (
		""
	) : (
		<>
			{count}
			<Text tone="sub">{lastText(last)}</Text>
		</>
	);

const NameCell = ({
	row,
	view,
	teams,
}: {
	row: RecordRow;
	view: RecordsView;
	teams: readonly TeamInfo[];
}) =>
	view.byType === "by_team" && row.root ? (
		<TeamLabel
			team={{ ...markOfInfo(teams[row.tid]), abbrev: row.abbrev }}
			name={rowName(row, view.byType)}
			href={teamUrl("team_history", row.tid)}
		/>
	) : (
		<Text tone={row.root ? undefined : "muted"}>
			{rowName(row, view.byType)}
			{view.byType === "by_div" && row.confName ? (
				<Text tone="sub">{row.confName}</Text>
			) : null}
		</Text>
	);

const col = (
	key: string,
	label: ReactNode,
	cell: (row: RecordRow) => ReactNode,
	sortValue: (row: RecordRow) => SortValue,
	tip?: string,
): Column<RecordRow> => ({ key, label, cell, tip, sortValue });

const columns = (
	view: RecordsView,
	teams: readonly TeamInfo[],
): Column<RecordRow>[] => [
	{
		...col(
			"name",
			copy.teamRecords.columns.name,
			(row) => <NameCell row={row} view={view} teams={teams} />,
			(row) => (row.region ? `${row.region} ${row.name}` : row.name),
		),
		align: "left",
		ascendingFirst: true,
	},
	col(
		"seasons",
		copy.terms.seasons.label,
		(row) => row.numSeasons,
		(row) => row.numSeasons,
	),
	{ key: "span", label: copy.teamRecords.columns.years, cell: spanText },
	col(
		"record",
		copy.terms.record.label,
		recordText,
		(row) => row.won - row.lost,
	),
	col(
		"winp",
		copy.teamRecords.columns.pct,
		(row) => helpers.roundWinp(row.winp),
		(row) => row.winp,
	),
	col(
		"playoffs",
		copy.terms.playoffs.label,
		(row) => countCell(row.playoffs, row.lastPlayoffs),
		(row) => row.playoffs,
	),
	col(
		"finals",
		copy.league.shared.finals,
		(row) => countCell(row.finals, row.lastFinals),
		(row) => row.finals,
	),
	col(
		"titles",
		copy.terms.titles.label,
		(row) => countCell(row.titles, row.lastTitle),
		(row) => row.titles,
	),
	col(
		"best",
		copy.league.shared.bestRecord,
		(row) => row.bestRecord || "",
		(row) => row.bestRecord,
		copy.teamRecords.columns.bestTip,
	),
	...wonAwards(view).map((award) =>
		col(
			award.shortName,
			award.shortName,
			(row) => row.custom[award.shortName] || "",
			(row) => row.custom[award.shortName],
			award.name,
		),
	),
];

// Every franchise's all-time ledger in one sortable table, with titles and playoff runs dated by the last one
const TeamRecords = (view: RecordsView) => {
	useTitleBar({
		title: copy.teamRecords.title,
		hideBar: true,
		dropdown: {
			fields: [
				{
					key: "byType",
					options: dropdownOptions.teamRecordType,
					value: view.byType,
				},
				{
					key: "filter",
					options: dropdownOptions.teamRecordsFilter,
					value: view.filter,
				},
			],
			view: "teamRecords",
		},
	});
	const { userTid, teamInfoCache } = useLocal(["userTid", "teamInfoCache"]);
	const [showFormer, setShowFormer] = useState(false);
	const hasFormer = view.byType === "by_team" && view.teams.some(isFormer);
	const cols = columns(view, teamInfoCache);
	const { sort, rows } = useColumnSort(
		view.teams.filter((row) => showFormer || !isFormer(row)),
		cols,
		{ key: "winp", dir: "desc" },
	);
	return (
		<Page>
			<EntityHeader
				title={copy.teamRecords.title}
				actions={
					<>
						<Segmented
							label={copy.teamRecords.group}
							items={BY_TYPES}
							value={view.byType}
							onChange={(byType) => goTo(byType, view.filter)}
						/>
						<Segmented
							label={copy.terms.seasons.label}
							items={FILTERS}
							value={view.filter}
							onChange={(filter) => goTo(view.byType, filter)}
						/>
					</>
				}
			/>
			<Panel
				title={copy.teamRecords.panelTitle}
				actions={
					hasFormer ? (
						<CheckboxGroup
							label={copy.teamRecords.rows}
							options={[{ id: FORMER, label: copy.teamRecords.formerRows }]}
							value={showFormer ? [FORMER] : []}
							onChange={(next) => setShowFormer(next.includes(FORMER))}
						/>
					) : null
				}
				flush
			>
				{rows.length === 0 ? (
					<EmptyState>{EMPTY.seasonsYet}</EmptyState>
				) : (
					<Table
						columns={cols}
						rows={rows}
						rowKey={(row) =>
							`${row.root ? "r" : "p"}-${row.tid}-${row.name}-${row.start}`
						}
						isSubject={(row) =>
							view.byType === "by_team" && row.root && row.tid === userTid
						}
						sort={sort}
						dense
					/>
				)}
			</Panel>
		</Page>
	);
};

export default TeamRecords;
