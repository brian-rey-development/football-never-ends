import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import type { View } from "@fne/contract";
import { EntityHeader, Page, Panel, Tabs, domainOf } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { DistTable, statLabel, type DistRow } from "./shared.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";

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
		domain: domainOf(values),
		stat,
	}));

// How one stat family is spread across the players who recorded it this season
const PlayerStatDists = (view: StatDistsView) => {
	useTitleBar({
		title: copy.playerStatDists.pageTitle,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: view.season },
				{
					key: "statType",
					options: dropdownOptions.statTypesDists,
					value: view.statType,
				},
			],
			view: "playerStatDists",
		},
		hideBar: true,
	});
	return (
		<Page>
			<EntityHeader
				context={fill(copy.players.shared.seasonContext, {
					season: view.season,
				})}
				title={copy.playerStatDists.title}
				details={[copy.playerStatDists.details]}
				actions={
					<SeasonSelect
						value={view.season}
						onChange={(season) => goTo(season, view.statType)}
					/>
				}
				tabs={
					<Tabs
						label={copy.terms.statCategory.label}
						items={CATEGORIES}
						value={view.statType}
						onChange={(id) => goTo(view.season, id)}
					/>
				}
			/>
			<Panel
				title={
					CATEGORIES.find((c) => c.id === view.statType)?.label ??
					copy.terms.stats.label
				}
				flush
			>
				<DistTable rows={rowsOf(view)} />
			</Panel>
		</Page>
	);
};

export default PlayerStatDists;
