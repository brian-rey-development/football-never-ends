import { copy, fill } from "../../copy.ts";
import {
	AnalyticsLayout,
	ButtonLink,
	FilterBar,
	Panel,
	type Column,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { EMPTY } from "../../components/domain/empty.ts";
import {
	LeaderCell,
	StatControls,
	seasonColumn,
	statName,
} from "../LeadersYears/shared.tsx";
import { latestFacts, type ProgressiveView, type Row } from "./model.ts";
import { RecordTrend } from "./RecordTrend.tsx";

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
		sortValue: (row) => row[kind.key]?.stat,
		cell: (row) => (
			<LeaderCell
				p={row[kind.key]}
				stat={view.stat}
				note={timesText(row, kind.key)}
			/>
		),
	})),
];

// How the career, active and single-season marks moved over the league's history, so a GM sees how far a player is from a record
const LeadersProgressive = (view: ProgressiveView) => {
	const table = useLeagueTable({
		name: "leaders-progressive",
		columns: columns(view),
		rows: view.allLeaders,
		rowKey: (row) => row.season,
		isSubject: (row) => !!row.yearByYear?.userTeam,
		initialSort: { key: "season", dir: "desc" },
		resetKey: `${view.stat}-${view.statType}-${view.playoffs}`,
		empty: EMPTY.gamesYet,
	});
	return (
		<AnalyticsLayout
			header={{
				title: statName(view.stat),
				context: copy.leadersProgressive.context,
				facts: latestFacts(view),
				actions: (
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
				),
			}}
			controls={
				<FilterBar>
					<StatControls view={view} route="leaders_progressive" />
				</FilterBar>
			}
			chart={<RecordTrend view={view} />}
		>
			<Panel
				title={copy.leadersProgressive.panelTitle}
				sub={fill(copy.leadersProgressive.count, {
					count: view.allLeaders.length,
				})}
				tip={copy.leadersProgressive.details}
				flush
			>
				{table.body}
			</Panel>
		</AnalyticsLayout>
	);
};

export default LeadersProgressive;
