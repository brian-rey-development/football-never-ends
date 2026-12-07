import { copy } from "../../copy.ts";
import { navigateLeague, teamUrl } from "../../util/links.ts";
import type { ReactNode } from "react";
import {
	CheckboxGroup,
	ExplorerLayout,
	FilterBar,
	Panel,
	Segmented,
	Tabs,
	TeamLabel,
	useViewState,
	type Column,
	type SortValue,
	Text,
} from "@fne/ui";
import { countText } from "../../../common/countText.ts";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { withLeagueAverage } from "../../components/leagueTable/averages.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import {
	BY_TYPES,
	FILTERS,
	isFormer,
	lastText,
	nounOf,
	recordText,
	rowName,
	spanText,
	wonAwards,
	type ByType,
	type Filter,
	type RecordRow,
	type RecordsView,
} from "./model.ts";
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

const COUNT_DECIMALS = 1;
const AVERAGE_SKIPPED = new Set(["name", "span", "record"]);

const averageOf = (col: Column<RecordRow>, mean: number) => {
	if (AVERAGE_SKIPPED.has(col.key)) {
		return "";
	}
	return col.key === "winp"
		? helpers.roundWinp(mean)
		: mean.toFixed(COUNT_DECIMALS);
};

const rowKey = (row: RecordRow) =>
	`${row.root ? "r" : "p"}-${row.tid}-${row.name}-${row.start}`;

// Every franchise's all-time ledger in one sortable table, with titles and playoff runs dated by the last one
const TeamRecords = (view: RecordsView) => {
	const { userTid, teamInfoCache } = useLocal(["userTid", "teamInfoCache"]);
	const [showFormer, setShowFormer] = useViewState("former", false);
	const byTeam = view.byType === "by_team";
	const hasFormer = byTeam && view.teams.some(isFormer);
	const visible = view.teams.filter((row) => showFormer || !isFormer(row));
	const search = useNameSearch(
		visible,
		(row) => rowName(row, view.byType),
		copy.leagueTable.findTeam,
	);
	const rows = byTeam ? search.rows : visible;
	const table = useLeagueTable({
		name: `team-records-${view.byType}`,
		columns: withLeagueAverage(
			columns(view, teamInfoCache),
			visible,
			averageOf,
		),
		rows,
		rowKey,
		isSubject: (row) => byTeam && row.root && row.tid === userTid,
		initialSort: { key: "winp", dir: "desc" },
		resetKey: `${view.byType}|${byTeam ? search.query : ""}`,
		rank: true,
		configurable: true,
		empty: EMPTY.seasonsYet,
	});
	return (
		<ExplorerLayout
			header={{
				title: copy.teamRecords.title,
				context: FILTERS.find((f) => f.id === view.filter)?.label,
				tabs: (
					<Tabs
						items={BY_TYPES}
						value={view.byType}
						onChange={(byType) => goTo(byType, view.filter)}
						label={copy.teamRecords.group}
					/>
				),
			}}
			filters={
				<FilterBar search={byTeam ? search.search : undefined}>
					<Segmented
						label={copy.terms.seasons.label}
						items={FILTERS}
						value={view.filter}
						onChange={(filter) => goTo(view.byType, filter)}
					/>
					{hasFormer ? (
						<CheckboxGroup
							label={copy.teamRecords.rows}
							options={[{ id: FORMER, label: copy.teamRecords.formerRows }]}
							value={showFormer ? [FORMER] : []}
							onChange={(next) => setShowFormer(next.includes(FORMER))}
						/>
					) : null}
					{table.control}
				</FilterBar>
			}
		>
			<Panel
				title={copy.teamRecords.panelTitle}
				sub={countText(rows.length, nounOf(view.byType))}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

export default TeamRecords;
