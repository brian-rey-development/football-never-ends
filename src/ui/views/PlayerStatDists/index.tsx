import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import type { View } from "@fne/contract";
import { AnalyticsLayout, Tabs } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import {
	useDistributions,
	type DistRow,
} from "../../components/distributions/useDistributions.tsx";
import { statLabel } from "../../components/distributions/labels.ts";
import { helpers } from "../../util/helpers.ts";

type StatDistsView = View<"playerStatDists">;

const CATEGORIES = [
	{ id: "passing", label: copy.players.shared.statCategories.passing },
	{
		id: "rushingReceiving",
		label: copy.players.shared.statCategories.rushingReceiving,
	},
	{ id: "blocking", label: copy.players.shared.statCategories.blocking },
	{ id: "defense", label: copy.players.shared.statCategories.defense },
	{ id: "kicking", label: copy.players.shared.statCategories.kicking },
	{ id: "punting", label: copy.players.shared.statCategories.punting },
	{ id: "returns", label: copy.players.shared.statCategories.returns },
];

const goTo = (season: number, statType: string) =>
	navigateLeague(["player_stat_dists", season, statType]);

const rowsOf = (view: StatDistsView): DistRow[] =>
	Object.entries(view.statsAll).map(([stat, values]) => ({
		key: stat,
		...statLabel(stat),
		values,
		format: (value) => helpers.roundStat(value, stat),
	}));

const Screen = (view: StatDistsView) => {
	const panels = useDistributions({
		name: `player-stat-dists-${view.statType}`,
		rows: rowsOf(view),
		unit: copy.terms.players.label,
		tableTitle:
			CATEGORIES.find((c) => c.id === view.statType)?.label ??
			copy.terms.stats.label,
	});
	return (
		<AnalyticsLayout
			header={{
				title: copy.playerStatDists.title,
				context: fill(copy.players.shared.seasonContext, {
					season: view.season,
				}),
				meta: copy.playerStatDists.details,
				actions: (
					<SeasonSelect
						value={view.season}
						onChange={(season) => goTo(season, view.statType)}
					/>
				),
				tabs: (
					<Tabs
						label={copy.terms.statCategory.label}
						items={CATEGORIES}
						value={view.statType}
						onChange={(id) => goTo(view.season, id)}
					/>
				),
			}}
			chart={panels.chart}
		>
			{panels.table}
		</AnalyticsLayout>
	);
};

// How one stat family is spread across the players who recorded it this season, so a stat line can be read against the league
const PlayerStatDists = (view: StatDistsView) => (
	<Screen key={view.statType} {...view} />
);

export default PlayerStatDists;
