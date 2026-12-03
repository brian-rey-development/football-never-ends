import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import type { View } from "@fne/contract";
import { EntityHeader, Page, Panel, domainOf } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import {
	DistTable,
	statLabel,
	type DistRow,
} from "../PlayerStatDists/shared.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";

type TeamDistsView = View<"teamStatDists">;

const rowsOf = (view: TeamDistsView): DistRow[] =>
	Object.entries(view.statsAll).map(([stat, values]) => ({
		key: stat,
		...statLabel(stat),
		values,
		domain: domainOf(values),
		stat,
	}));

// How every team's season totals are spread, so a team can see where it sits against the league
const TeamStatDists = (view: TeamDistsView) => {
	useTitleBar({
		title: copy.teamStatDists.title,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: view.season },
			],
			view: "teamStatDists",
		},
		hideBar: true,
	});
	return (
		<Page>
			<EntityHeader
				context={fill(copy.league.shared.seasonOf, { season: view.season })}
				title={copy.teamStatDists.title}
				actions={
					<SeasonSelect
						value={view.season}
						onChange={(season) => navigateLeague(["team_stat_dists", season])}
					/>
				}
			/>
			<Panel title={copy.teamStatDists.panelTitle} flush>
				<DistTable rows={rowsOf(view)} />
			</Panel>
		</Page>
	);
};

export default TeamStatDists;
