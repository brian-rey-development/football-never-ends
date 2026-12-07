import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { getCols } from "../../util/getCols.ts";
import {
	AnalyticsLayout,
	FilterBar,
	Panel,
	Segmented,
	Tabs,
	useViewState,
	type Column,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { GamesFilter } from "../../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	CATEGORIES,
	SIDES,
	categoryLabel,
	categoryOf,
	colKey,
	sideOf,
	tableKey,
} from "../TeamStats/model.ts";
import { statValue, type LeagueStatsView, type SeasonRow } from "./model.ts";
import { StatPicker, StatTrend, optionFor, statOptions } from "./StatTrend.tsx";
import { EMPTY } from "../../components/domain/empty.ts";

type Route = Pick<LeagueStatsView, "team" | "teamOpponent" | "playoffs">;

const ALL_TEAMS = [
	{ value: "all" as const, label: copy.leagueStats.wholeLeague },
];

const goTo = ({ teamOpponent, playoffs }: Route, slug: string) =>
	navigateLeague(["league_stats", slug, teamOpponent, playoffs]);

// Whole-league rows are averages per team, so wins and losses can be fractions
const averaged = (value: number | undefined) =>
	value === undefined
		? ""
		: Number.isInteger(value)
			? String(value)
			: value.toFixed(1);

const seasonHref = (view: LeagueStatsView, season: number) =>
	view.team === "all"
		? helpers.leagueUrl([
				"team_stats",
				season,
				view.teamOpponent,
				view.playoffs,
			])
		: helpers.leagueUrl(["roster", helpers.getTeamUrlPart(view.team), season]);

const recordText = (view: LeagueStatsView, s: SeasonRow) =>
	[
		statValue(s, "won"),
		statValue(s, "lost"),
		view.ties ? statValue(s, "tied") : undefined,
	]
		.filter((value) => value !== undefined)
		.map(averaged)
		.join("-");

const statColumns = (view: LeagueStatsView): Column<SeasonRow>[] =>
	view.stats.map((stat) => {
		const col = getCols([colKey(stat)])[0]!;
		return {
			key: stat,
			label: col.title,
			tip: col.desc,
			sortValue: (s) => statValue(s, stat),
			cell: (s) => {
				const value = statValue(s, stat);
				return value === undefined ? "" : helpers.roundStat(value, stat);
			},
		};
	});

const columns = (view: LeagueStatsView): Column<SeasonRow>[] => [
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		sortValue: (s) => s.season,
		cell: (s) => <a href={seasonHref(view, s.season)}>{s.season}</a>,
	},
	...(view.team === "all"
		? [
				{
					key: "teams",
					label: copy.terms.teams.label,
					sortValue: (s: SeasonRow) => s.numTeams,
					cell: (s: SeasonRow) => s.numTeams,
				},
			]
		: []),
	{
		key: "record",
		label: copy.terms.record.label,
		tip: view.team === "all" ? copy.leagueStats.recordTip : undefined,
		sortValue: (s) => statValue(s, "won"),
		cell: (s) => recordText(view, s),
	},
	{
		key: "age",
		label: copy.terms.age.label,
		tip: copy.leagueStats.ageTip,
		sortValue: (s) => statValue(s, "avgAge"),
		cell: (s) => statValue(s, "avgAge")?.toFixed(1) ?? "",
	},
	...statColumns(view),
];

const seriesLabel = (
	view: LeagueStatsView,
	names: readonly { region: string }[],
) =>
	view.team === "all"
		? copy.leagueStats.chart.leagueAverage
		: (names[view.team]?.region ?? copy.leagueStats.chart.leagueAverage);

const scopeText = (
	view: LeagueStatsView,
	names: readonly { region: string; name: string }[],
) => {
	if (view.team === "all") {
		return copy.leagueStats.scope.averageTeam;
	}
	const t = names[view.team];
	return t
		? fill(copy.leagueStats.scope.teamEverySeason, {
				team: `${t.region} ${t.name}`,
			})
		: copy.leagueStats.scope.everySeason;
};

// One stat family across the league's history, for the average team or one franchise, with the chart on the stat picked and the table of every stat under it
const LeagueStats = (view: LeagueStatsView) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const [picked, setPicked] = useViewState<string | undefined>(
		"stat",
		undefined,
	);
	const options = statOptions(view);
	const option = optionFor(options, picked);
	const category = categoryOf(view.teamOpponent);
	const side = sideOf(view.teamOpponent);
	const table = useLeagueTable({
		name: `league-stats-${view.teamOpponent}`,
		columns: columns(view),
		rows: view.seasons,
		rowKey: (s) => s.season,
		initialSort: { key: "season", dir: "desc" },
		resetKey: `${view.team}-${view.playoffs}`,
		configurable: true,
		empty: EMPTY.gamesYet,
	});
	const route = (next: Partial<Route>) => {
		const merged = { ...view, ...next };
		goTo(
			merged,
			merged.team === "all" ? "all" : helpers.getTeamUrlPart(merged.team),
		);
	};
	return (
		<AnalyticsLayout
			header={{
				title: copy.leagueStats.title,
				context: scopeText(view, teamInfoCache),
				actions: (
					<TeamSelect
						value={view.team}
						extra={ALL_TEAMS}
						onChange={(team) => route({ team })}
					/>
				),
				tabs: (
					<Tabs
						items={[...CATEGORIES]}
						value={category}
						onChange={(id) => route({ teamOpponent: tableKey(id, side) })}
						label={copy.terms.statCategory.label}
					/>
				),
			}}
			controls={
				<FilterBar>
					{option ? (
						<StatPicker
							options={options}
							value={option.stat}
							onChange={setPicked}
						/>
					) : null}
					<Segmented
						label={copy.league.shared.side}
						items={SIDES}
						value={side}
						onChange={(next) =>
							route({ teamOpponent: tableKey(category, next) })
						}
					/>
					<GamesFilter
						value={view.playoffs}
						onChange={(playoffs) => route({ playoffs })}
					/>
					{table.control}
				</FilterBar>
			}
			chart={
				<StatTrend
					view={view}
					option={option}
					seriesLabel={seriesLabel(view, teamInfoCache)}
				/>
			}
		>
			<Panel
				title={categoryLabel(view.teamOpponent)}
				sub={fill(copy.leagueStats.count, { count: view.seasons.length })}
				flush
			>
				{table.body}
			</Panel>
		</AnalyticsLayout>
	);
};

export default LeagueStats;
