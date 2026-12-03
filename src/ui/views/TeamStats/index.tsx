import { copy, fill } from "../../copy.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { navigateLeague, teamUrl } from "../../util/links.ts";
import { getCols } from "../../util/getCols.ts";
import {
	Table,
	EntityHeader,
	Page,
	Panel,
	Segmented,
	TREND_CLASS,
	Tabs,
	useColumnSort,
	type Column,
	type Sort,
} from "@fne/ui";
import {
	StatCharts,
	type ChartRow,
} from "../../components/StatCharts/index.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	CATEGORIES,
	SIDES,
	categoryLabel,
	categoryOf,
	chartSort,
	pairOf,
	colKey,
	sideOf,
	statOf,
	tableKey,
	teamName,
	trendOfStat,
	type TeamRow,
	type TeamStatsView,
} from "./model.ts";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { EMPTY } from "../../components/domain/empty.ts";

const SEASON_TYPES = [
	{ id: "regularSeason" as const, label: copy.terms.regularSeason.label },
	{ id: "playoffs" as const, label: copy.terms.playoffs.label },
];

type Route = Pick<TeamStatsView, "season" | "teamOpponent" | "playoffs">;

const goTo = ({ season, teamOpponent, playoffs }: Route) =>
	navigateLeague(["team_stats", season, teamOpponent, playoffs]);

const averageText = (view: TeamStatsView, stat: string) => {
	const value = view.averages?.[stat];
	return typeof value === "number" ? helpers.roundStat(value, stat) : undefined;
};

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
					<span className={TREND_CLASS[trendOfStat(view, t, stat)]}>
						{helpers.roundStat(value, stat)}
					</span>
				);
			},
			total: averageText(view, stat),
		};
	});

const columns = (view: TeamStatsView): Column<TeamRow>[] => [
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (t) => teamName(t),
		cell: (t) => (
			<TeamCell tid={t.tid} name={{ text: teamName(t) }} season={view.season} />
		),
		total: copy.teamStats.leagueAverage,
	},
	{
		key: "won",
		label: copy.terms.record.label,
		sortValue: (t) => statOf(t, "won"),
		cell: (t) => helpers.formatRecord(t.seasonAttrs),
	},
	...statColumns(view),
];

type SortedTable = {
	view: TeamStatsView;
	cols: Column<TeamRow>[];
	rows: TeamRow[];
	sort: Sort;
};

const StatsTable = ({ view, cols, rows, sort }: SortedTable) => {
	const { userTid } = useLocal(["userTid"]);
	return (
		<Table
			columns={cols}
			rows={rows}
			rowKey={(t) => t.tid}
			isSubject={(t) => t.tid === userTid}
			sort={sort}
			dense
			empty={EMPTY.gamesYet}
		/>
	);
};

const StatsPanel = ({ view, cols, rows, sort }: SortedTable) => {
	const category = categoryOf(view.teamOpponent);
	const side = sideOf(view.teamOpponent);
	return (
		<Panel
			title={categoryLabel(view.teamOpponent)}
			actions={
				<>
					<Segmented
						label={copy.league.shared.side}
						items={SIDES}
						value={side}
						onChange={(next) =>
							goTo({ ...view, teamOpponent: tableKey(category, next) })
						}
					/>
					<Segmented
						label={copy.terms.games.label}
						items={SEASON_TYPES}
						value={view.playoffs}
						onChange={(playoffs) => goTo({ ...view, playoffs })}
					/>
				</>
			}
			flush
		>
			<StatsTable view={view} cols={cols} rows={rows} sort={sort} />
		</Panel>
	);
};

const chartRows = (view: TeamStatsView, userTid: number): ChartRow[] =>
	view.teams.map((t) => ({
		id: t.tid,
		name: teamName(t),
		tag: t.seasonAttrs.abbrev,
		href: teamUrl("roster", t.tid, view.season),
		mine: t.tid === userTid,
		value: (stat) => statOf(t, stat),
	}));

const measure = {
	label: (stat: string) => getCols([colKey(stat)])[0]!.title,
	name: (stat: string) => {
		const col = getCols([colKey(stat)])[0]!;
		return col.desc ?? col.title;
	},
	format: (stat: string, value: number) =>
		String(helpers.roundStat(value, stat)),
};

const StatsBody = ({ view }: { view: TeamStatsView }) => {
	const { userTid } = useLocal(["userTid"]);
	const cols = columns(view);
	const { sort, rows } = useColumnSort(
		view.teams.filter((t) => t.stats.gp > 0),
		cols,
		{ key: "won", dir: "desc" },
	);
	const category = categoryOf(view.teamOpponent);
	const side = sideOf(view.teamOpponent);
	const charted = chartSort(sort, category, side);
	return (
		<>
			<StatCharts
				rows={chartRows(view, userTid)}
				stat={charted.stat}
				dir={charted.dir}
				pair={pairOf(category, side)}
				measure={measure}
				tagMine
			/>
			<StatsPanel view={view} cols={cols} rows={rows} sort={sort} />
		</>
	);
};

// Every team side by side in one stat family, colored by league rank so strengths and holes stand out at a glance
const TeamStats = (view: TeamStatsView) => {
	useTitleBar({
		title: copy.teamStats.title,
		hideBar: true,
		jumpTo: true,
		jumpToSeason: view.season,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: view.season },
				{
					key: "teamOpponent",
					options: dropdownOptions.teamOpponentAdvanced,
					value: view.teamOpponent,
				},
				{
					key: "playoffs",
					options: dropdownOptions.playoffs,
					value: view.playoffs,
				},
			],
			view: "teamStats",
		},
	});
	const category = categoryOf(view.teamOpponent);
	const side = sideOf(view.teamOpponent);
	return (
		<Page>
			<EntityHeader
				context={fill(copy.league.shared.seasonOf, { season: view.season })}
				title={copy.teamStats.title}
				details={[copy.teamStats.rankTip]}
				actions={
					<SeasonSelect
						value={view.season}
						onChange={(season) => goTo({ ...view, season })}
					/>
				}
				tabs={
					<Tabs
						items={[...CATEGORIES]}
						value={category}
						onChange={(id) =>
							goTo({ ...view, teamOpponent: tableKey(id, side) })
						}
						label={copy.terms.statCategory.label}
					/>
				}
			/>
			<StatsBody key={view.teamOpponent} view={view} />
		</Page>
	);
};

export default TeamStats;
