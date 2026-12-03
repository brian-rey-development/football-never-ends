import useTitleBar from "../../hooks/useTitleBar.tsx";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import {
	ButtonLink,
	Table,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	usePages,
	type Column,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { formatStatsDropdown, seasonColumn } from "../LeadersYears/index.tsx";
import { LeaderCell, StatControls, statName } from "../LeadersYears/shared.tsx";
import { RecordTrend } from "./RecordTrend.tsx";
import { EMPTY } from "../../components/domain/empty.ts";

type ProgressiveView = View<"leadersProgressive">;
type Row = ProgressiveView["allLeaders"][number];

const KINDS = [
	{
		key: "yearByYear",
		tip: undefined,
		...copy.leadersProgressive.kinds.yearByYear,
	},
	{ key: "active", ...copy.leadersProgressive.kinds.active },
	{ key: "career", ...copy.leadersProgressive.kinds.career },
	{ key: "singleSeason", ...copy.leadersProgressive.kinds.singleSeason },
] as const;

const timesText = (row: Row, kind: (typeof KINDS)[number]["key"]) => {
	const count = kind === "yearByYear" ? row.yearByYear?.count : undefined;
	return count && count > 1
		? fill(copy.league.shared.nthTime, { ordinal: helpers.ordinal(count) })
		: undefined;
};

const columns = (view: ProgressiveView): Column<Row>[] => [
	seasonColumn<Row>(),
	...KINDS.map((kind): Column<Row> => ({
		key: kind.key,
		label: kind.label,
		tip: kind.tip,
		align: "left",
		cell: (row) => (
			<LeaderCell
				p={row[kind.key]}
				stat={view.stat}
				note={timesText(row, kind.key)}
			/>
		),
	})),
];

const PAGE_SIZE = 25;

const SeasonsTable = ({ view }: { view: ProgressiveView }) => {
	const rows = view.allLeaders.toSorted((a, b) => b.season - a.season);
	const { shown, pager } = usePages(rows, PAGE_SIZE);
	return (
		<>
			<Table
				columns={columns(view)}
				rows={shown}
				rowKey={(row) => row.season}
				isSubject={(row) => !!row.yearByYear?.userTeam}
			/>
			{pager}
		</>
	);
};

// How the season, career and single-season marks moved over the league's history
const LeadersProgressive = (view: ProgressiveView) => {
	useTitleBar({
		title: copy.leadersProgressive.pageTitle,
		dropdown: {
			fields: [
				{
					key: "stat",
					options: formatStatsDropdown(view.stats),
					value: view.stat,
				},
				{
					key: "statType",
					options: dropdownOptions.statTypesStrict,
					value: view.statType,
				},
				{
					key: "playoffs",
					options: dropdownOptions.playoffsCombined,
					value: view.playoffs,
				},
			],
			view: "leadersProgressive",
		},
		hideBar: true,
	});
	return (
		<Page>
			<EntityHeader
				context={copy.leadersProgressive.context}
				title={statName(view.stat)}
				details={[copy.leadersProgressive.details]}
				actions={
					<>
						<StatControls view={view} route="leaders_progressive" />
						<ButtonLink
							href={helpers.leagueUrl([
								"leaders_years",
								view.stat,
								view.statType,
								view.playoffs,
							])}
						>
							{copy.leadersProgressive.leadersBySeason}
						</ButtonLink>
					</>
				}
			/>
			<RecordTrend view={view} />
			<Panel
				title={copy.leadersProgressive.panelTitle}
				flush={view.allLeaders.length > 0}
			>
				{view.allLeaders.length === 0 ? (
					<EmptyState>{EMPTY.gamesYet}</EmptyState>
				) : (
					<SeasonsTable view={view} />
				)}
			</Panel>
		</Page>
	);
};

export default LeadersProgressive;
