import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import type { View } from "@fne/contract";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import {
	DistributionLayout,
	type DistRow,
} from "../../components/distributions/DistributionLayout.tsx";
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
const TeamStatDists = (view: TeamDistsView) => (
	<DistributionLayout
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
		name="team-stat-dists"
		rows={rowsOf(view)}
		unit={copy.terms.teams.label}
		tableTitle={copy.teamStatDists.panelTitle}
		subjectName={copy.terms.yourTeam.label}
	/>
);

export default TeamStatDists;
