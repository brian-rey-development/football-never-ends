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
	PODIUM,
	bestFinish,
	summaryFacts,
	type SeasonLeaders,
	type YearsView,
} from "./model.ts";
import { LeaderTrend } from "./LeaderTrend.tsx";
import { LeaderCell, StatControls, seasonColumn, statName } from "./shared.tsx";

const placeColumn = (
	view: YearsView,
	place: number,
): Column<SeasonLeaders> => ({
	key: `place${place}`,
	label: helpers.ordinal(place + 1),
	align: "left",
	sortValue: (row) => row.leaders[place]?.stat,
	cell: (row) => (
		<LeaderCell p={row.leaders[place]} stat={view.stat} strong={place === 0} />
	),
});

const finishColumn = (view: YearsView): Column<SeasonLeaders> => ({
	key: "yourFinish",
	label: copy.leadersYears.yourFinish,
	tip: copy.leadersYears.yourFinishTip,
	align: "left",
	ascendingFirst: true,
	sortValue: (row) => bestFinish(row)?.place,
	cell: (row) => {
		const finish = bestFinish(row);
		return (
			<LeaderCell
				p={finish?.leader}
				stat={view.stat}
				note={finish ? helpers.ordinal(finish.place) : undefined}
			/>
		);
	},
});

const columns = (view: YearsView): Column<SeasonLeaders>[] => [
	seasonColumn<SeasonLeaders>(),
	...Array.from({ length: PODIUM }, (_, place) => placeColumn(view, place)),
	finishColumn(view),
];

// Who led the league in one stat, season by season, so eras can be compared and a GM sees where his own players finished
const LeadersYears = (view: YearsView) => {
	const table = useLeagueTable({
		name: "leaders-years",
		columns: columns(view),
		rows: view.allLeaders,
		rowKey: (row) => row.season,
		isSubject: (row) => !!row.leaders[0]?.userTeam,
		initialSort: { key: "season", dir: "desc" },
		resetKey: `${view.stat}-${view.statType}-${view.playoffs}`,
		empty: EMPTY.gamesYet,
	});
	return (
		<AnalyticsLayout
			header={{
				title: statName(view.stat),
				context: copy.leadersYears.context,
				facts: view.allLeaders.length > 0 ? summaryFacts(view) : undefined,
				actions: (
					<ButtonLink
						href={helpers.leagueUrl([
							"leaders_progressive",
							view.stat,
							view.statType,
							view.playoffs,
						])}
					>
						{copy.leadersYears.recordsOverTime}
					</ButtonLink>
				),
			}}
			controls={
				<FilterBar>
					<StatControls view={view} route="leaders_years" />
				</FilterBar>
			}
			chart={<LeaderTrend view={view} />}
		>
			<Panel
				title={copy.leadersYears.panelTitle}
				sub={fill(copy.leadersYears.count, { count: view.allLeaders.length })}
				tip={copy.league.shared.qualified}
				flush
			>
				{table.body}
			</Panel>
		</AnalyticsLayout>
	);
};

export default LeadersYears;
