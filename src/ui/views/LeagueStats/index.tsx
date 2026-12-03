import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { getCols } from "../../util/getCols.ts";
import {
	Table,
	EntityHeader,
	Page,
	Panel,
	Segmented,
	Tabs,
	usePages,
	type Column,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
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
import { StatTrend } from "./StatTrend.tsx";
import { EMPTY } from "../../components/domain/empty.ts";

const PAGE_SIZE = 50;

type Route = Pick<LeagueStatsView, "team" | "teamOpponent" | "playoffs">;

const SEASON_TYPES = [
	{ id: "regularSeason" as const, label: copy.terms.regularSeason.label },
	{ id: "playoffs" as const, label: copy.terms.playoffs.label },
];

const ALL_TEAMS = [
	{ value: "all" as const, label: copy.leagueStats.wholeLeague },
];

const goTo = ({ team, teamOpponent, playoffs }: Route, slug: string) =>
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
		cell: (s) => <a href={seasonHref(view, s.season)}>{s.season}</a>,
	},
	...(view.team === "all"
		? [
				{
					key: "teams",
					label: copy.terms.teams.label,
					cell: (s: SeasonRow) => s.numTeams,
				},
			]
		: []),
	{
		key: "record",
		label: copy.terms.record.label,
		tip: view.team === "all" ? copy.leagueStats.recordTip : undefined,
		cell: (s) => recordText(view, s),
	},
	{
		key: "age",
		label: copy.terms.age.label,
		tip: copy.leagueStats.ageTip,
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

// One stat family across the league's history, for the average team or one franchise
const LeagueStats = (view: LeagueStatsView) => {
	useTitleBar({
		title: copy.leagueStats.title,
		dropdown: {
			fields: [
				{
					key: "team",
					options: { type: "teams", all: true },
					value: view.team,
				},
				{
					key: "teamOpponent",
					options: dropdownOptions.teamAdvanced,
					value: view.teamOpponent,
				},
				{
					key: "playoffs",
					options: dropdownOptions.playoffs,
					value: view.playoffs,
				},
			],
			view: "leagueStats",
		},
		hideBar: true,
	});
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const category = categoryOf(view.teamOpponent);
	const side = sideOf(view.teamOpponent);
	const seasons = view.seasons.toSorted((a, b) => b.season - a.season);
	const { shown, pager } = usePages(
		seasons,
		PAGE_SIZE,
		`${view.team}-${view.teamOpponent}-${view.playoffs}`,
	);
	const route = (next: Partial<Route>) => {
		const merged = { ...view, ...next };
		goTo(
			merged,
			merged.team === "all" ? "all" : helpers.getTeamUrlPart(merged.team),
		);
	};
	return (
		<Page>
			<EntityHeader
				context={scopeText(view, teamInfoCache)}
				title={copy.leagueStats.title}
				actions={
					<TeamSelect
						value={view.team}
						extra={ALL_TEAMS}
						onChange={(team) => route({ team })}
					/>
				}
				tabs={
					<Tabs
						items={[...CATEGORIES]}
						value={category}
						onChange={(id) => route({ teamOpponent: tableKey(id, side) })}
						label={copy.terms.statCategory.label}
					/>
				}
			/>
			<StatTrend view={view} seriesLabel={seriesLabel(view, teamInfoCache)} />
			<Panel
				title={categoryLabel(view.teamOpponent)}
				actions={
					<>
						<Segmented
							label={copy.league.shared.side}
							items={SIDES}
							value={side}
							onChange={(next) =>
								route({ teamOpponent: tableKey(category, next) })
							}
						/>
						<Segmented
							label={copy.terms.games.label}
							items={SEASON_TYPES}
							value={view.playoffs}
							onChange={(playoffs) => route({ playoffs })}
						/>
					</>
				}
				flush
			>
				<Table
					columns={columns(view)}
					rows={shown}
					rowKey={(s) => s.season}
					dense
					empty={EMPTY.gamesYet}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default LeagueStats;
