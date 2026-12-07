import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { getCols } from "../../util/getCols.ts";
import {
	ExplorerLayout,
	FilterBar,
	Panel,
	StateMark,
	Tabs,
	Text,
	type Column,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamFilterSelect, teamSlug } from "../../components/TeamSelect.tsx";
import {
	GamesFilter,
	useNameSearch,
} from "../../components/leagueTable/filters.tsx";
import { withLeagueAverage } from "../../components/leagueTable/averages.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	CATEGORIES,
	ageOf,
	categoryName,
	leadStat,
	rowKey,
	seasonLabel,
	statText,
	statValue,
	teamOf,
	type SeasonChoice,
	type StatRow,
	type StatsView,
} from "./model.ts";

const SEASON_EXTRA = [
	{ value: "career" as const, label: copy.terms.career.label },
	{ value: "all" as const, label: copy.playerStats.everySeason },
];

type Route = Pick<StatsView, "season" | "statType" | "playoffs"> & {
	team: string;
};

const goTo = ({ team, season, statType, playoffs }: Route) =>
	navigateLeague(["player_stats", team, season, statType, playoffs]);

const PlayerCell = ({
	row,
	season,
}: {
	row: StatRow;
	season: SeasonChoice;
}) => {
	const team = teamOf(row, season);
	return (
		<>
			<a href={helpers.leagueUrl(["player", row.pid])}>
				{row.firstName} {row.lastName}
			</a>
			{row.watch ? (
				<StateMark icon="starFilled" label={copy.players.shared.onWatchlist} />
			) : null}
			<Text tone="sub">
				{[
					row.pos,
					team.abbrev,
					row.hof ? copy.players.shared.hallOfFame : undefined,
				]
					.filter(Boolean)
					.join(", ")}
			</Text>
		</>
	);
};

const statColumns = (view: StatsView): Column<StatRow>[] =>
	view.stats.map((stat) => {
		const col = getCols([`stat:${stat}`])[0]!;
		return {
			key: stat,
			label: col.title,
			tip: col.desc,
			sortValue: (row: StatRow) => statValue(row, stat),
			cell: (row: StatRow) => {
				const value = statValue(row, stat);
				return value === undefined
					? (statText(row, stat) ?? "")
					: helpers.roundStat(value, stat);
			},
		};
	});

const columns = (view: StatsView): Column<StatRow>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (row) => row.lastName,
		cell: (row) => <PlayerCell row={row} season={view.season} />,
	},
	...(view.season === "all"
		? [
				{
					key: "season",
					label: copy.terms.season.label,
					sortValue: (row: StatRow) => row.stats.season,
					cell: (row: StatRow) => row.stats.season,
				},
			]
		: []),
	{
		key: "age",
		label: copy.terms.age.label,
		ascendingFirst: true,
		sortValue: (row) => ageOf(row, view.season),
		cell: (row) => ageOf(row, view.season),
	},
	...statColumns(view),
];

const AVERAGE_SKIPPED = new Set(["season", "age"]);

const averageOf = (col: Column<StatRow>, mean: number) =>
	AVERAGE_SKIPPED.has(col.key) ? "" : helpers.roundStat(mean, col.key);

const Screen = ({ view }: { view: StatsView }) => {
	const { userTid } = useLocal(["userTid"]);
	const search = useNameSearch(
		view.players,
		(row) => `${row.firstName} ${row.lastName}`,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: `player-stats-${view.statType}`,
		columns: withLeagueAverage(columns(view), view.players, averageOf),
		rows: search.rows,
		rowKey: (row) => rowKey(row, view.season),
		isSubject: (row) => teamOf(row, view.season).tid === userTid,
		initialSort: { key: leadStat(view.statType), dir: "desc" },
		resetKey: search.query,
		rank: true,
		configurable: true,
		empty: copy.playerStats.empty,
	});
	const route: Route = { ...view, team: teamSlug(view.team) };
	return (
		<ExplorerLayout
			header={{
				title: copy.playerStats.title,
				context: seasonLabel(view.season),
				actions: (
					<>
						<TeamFilterSelect
							value={view.team}
							onChange={(team) => goTo({ ...route, team })}
						/>
						<SeasonSelect
							value={view.season}
							extra={SEASON_EXTRA}
							onChange={(season) => goTo({ ...route, season })}
						/>
					</>
				),
				tabs: (
					<Tabs
						items={[...CATEGORIES]}
						value={view.statType}
						onChange={(statType) => goTo({ ...route, statType })}
						label={copy.terms.statCategory.label}
					/>
				),
			}}
			filters={
				<FilterBar search={search.search}>
					<GamesFilter
						value={view.playoffs}
						kinds={["regularSeason", "playoffs", "combined"]}
						onChange={(playoffs) => goTo({ ...route, playoffs })}
					/>
					{table.control}
				</FilterBar>
			}
		>
			<Panel
				title={categoryName(view.statType)}
				sub={fill(copy.playerStats.count, { count: search.rows.length })}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

// One stat family at a time across the league, so a GM compares like with like and sorts by what matters for that group
const PlayerStats = (view: StatsView) => (
	<Screen key={view.statType} view={view} />
);

export default PlayerStats;
