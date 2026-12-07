import { copy, fill } from "../../copy.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { navigateLeague } from "../../util/links.ts";
import { getCols } from "../../util/getCols.ts";
import {
	ExplorerLayout,
	FilterBar,
	Panel,
	Segmented,
	Tabs,
	Text,
	type Column,
	type Trend,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import {
	GamesFilter,
	useNameSearch,
} from "../../components/leagueTable/filters.tsx";
import { withLeagueAverage } from "../../components/leagueTable/averages.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { EMPTY } from "../../components/domain/empty.ts";
import {
	CATEGORIES,
	SIDES,
	categoryLabel,
	categoryOf,
	colKey,
	initialSort,
	sideOf,
	statOf,
	tableKey,
	teamName,
	trendOfStat,
	type TeamRow,
	type TeamStatsView,
} from "./model.ts";

const trendTone = (trend: Trend) => (trend === "neutral" ? undefined : trend);

type Route = Pick<TeamStatsView, "season" | "teamOpponent" | "playoffs">;

const goTo = ({ season, teamOpponent, playoffs }: Route) =>
	navigateLeague(["team_stats", season, teamOpponent, playoffs]);

const statColumns = (view: TeamStatsView): Column<TeamRow>[] =>
	view.stats.map((stat) => {
		const col = getCols([colKey(stat)])[0]!;
		return {
			key: stat,
			label: col.title,
			tip: col.desc,
			sortValue: (t: TeamRow) => statOf(t, stat),
			cell: (t: TeamRow) => {
				const value = statOf(t, stat);
				return value === undefined ? (
					""
				) : (
					<Text tone={trendTone(trendOfStat(view, t, stat))}>
						{helpers.roundStat(value, stat)}
					</Text>
				);
			},
		};
	});

const columns = (view: TeamStatsView): Column<TeamRow>[] => [
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (t) => teamName(t),
		cell: (t) => (
			<TeamCell tid={t.tid} name={{ text: teamName(t) }} season={view.season} />
		),
	},
	{
		key: "won",
		label: copy.terms.record.label,
		sortValue: (t) => statOf(t, "won"),
		cell: (t) => helpers.formatRecord(t.seasonAttrs),
	},
	...statColumns(view),
];

const AVERAGE_SKIPPED = new Set(["team", "won"]);

const averageOf = (col: Column<TeamRow>, mean: number) =>
	AVERAGE_SKIPPED.has(col.key) ? "" : helpers.roundStat(mean, col.key);

const Screen = ({ view }: { view: TeamStatsView }) => {
	const { userTid } = useLocal(["userTid"]);
	const played = view.teams.filter((t) => t.stats.gp > 0);
	const search = useNameSearch(played, teamName, copy.leagueTable.findTeam);
	const table = useLeagueTable({
		name: `team-stats-${view.teamOpponent}`,
		columns: withLeagueAverage(columns(view), played, averageOf),
		rows: search.rows,
		rowKey: (t) => t.tid,
		isSubject: (t) => t.tid === userTid,
		initialSort: initialSort(view.teamOpponent, view.stats),
		resetKey: search.query,
		rank: true,
		configurable: true,
		empty: EMPTY.gamesYet,
	});
	const category = categoryOf(view.teamOpponent);
	const side = sideOf(view.teamOpponent);
	return (
		<ExplorerLayout
			header={{
				title: copy.teamStats.title,
				context: fill(copy.league.shared.seasonOf, { season: view.season }),
				actions: (
					<SeasonSelect
						value={view.season}
						onChange={(season) => goTo({ ...view, season })}
					/>
				),
				tabs: (
					<Tabs
						items={[...CATEGORIES]}
						value={category}
						onChange={(id) =>
							goTo({ ...view, teamOpponent: tableKey(id, side) })
						}
						label={copy.terms.statCategory.label}
					/>
				),
			}}
			filters={
				<FilterBar search={search.search}>
					<Segmented
						label={copy.league.shared.side}
						items={SIDES}
						value={side}
						onChange={(next) =>
							goTo({ ...view, teamOpponent: tableKey(category, next) })
						}
					/>
					<GamesFilter
						value={view.playoffs}
						onChange={(playoffs) => goTo({ ...view, playoffs })}
					/>
					{table.control}
				</FilterBar>
			}
		>
			<Panel
				title={categoryLabel(view.teamOpponent)}
				sub={fill(copy.teamStats.count, { count: search.rows.length })}
				tip={copy.teamStats.rankTip}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

// Every team side by side in one stat family, colored by league rank, with the league average underneath, so a GM sees where his team leads or trails and sorting a column ranks the league on it
const TeamStats = (view: TeamStatsView) => (
	<Screen key={view.teamOpponent} view={view} />
);

export default TeamStats;
