import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import type { View } from "@fne/contract";
import { AnalyticsLayout } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import {
	useDistributions,
	type DistRow,
} from "../../components/distributions/useDistributions.tsx";
import { statLabel } from "../../components/distributions/labels.ts";
import { helpers } from "../../util/helpers.ts";

type TeamDistsView = View<"teamStatDists">;

const rowsOf = (view: TeamDistsView): DistRow[] =>
	Object.entries(view.statsAll).map(([stat, values]) => ({
		key: stat,
		...statLabel(stat),
		values,
		format: (value) => helpers.roundStat(value, stat),
		subject: view.userStats[stat],
	}));

// How every team's season totals are spread, so a team can see where it sits against the league
const TeamStatDists = (view: TeamDistsView) => {
	const panels = useDistributions({
		name: "team-stat-dists",
		rows: rowsOf(view),
		unit: copy.terms.teams.label,
		tableTitle: copy.teamStatDists.panelTitle,
		subjectName: copy.terms.yourTeam.label,
	});
	return (
		<AnalyticsLayout
			header={{
				title: copy.teamStatDists.title,
				context: fill(copy.league.shared.seasonOf, { season: view.season }),
				actions: (
					<SeasonSelect
						value={view.season}
						onChange={(season) => navigateLeague(["team_stat_dists", season])}
					/>
				),
			}}
			chart={panels.chart}
		>
			{panels.table}
		</AnalyticsLayout>
	);
};

export default TeamStatDists;
