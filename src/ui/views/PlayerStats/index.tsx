import { copy } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { getCols } from "../../util/getCols.ts";
import {
	Table,
	EntityHeader,
	Page,
	Panel,
	Segmented,
	StateMark,
	Tabs,
	useColumnSort,
	usePages,
	type Column,
	type Sort,
	Text,
} from "@fne/ui";
import {
	StatCharts,
	type ChartRow,
} from "../../components/StatCharts/index.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamFilterSelect, teamSlug } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	CATEGORIES,
	SEASON_TYPES,
	PAIRS,
	ageOf,
	categoryName,
	chartStat,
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
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";

const PAGE_SIZE = 50;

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

type TableProps = {
	view: StatsView;
	cols: Column<StatRow>[];
	rows: StatRow[];
	sort: Sort;
};

const StatsTable = ({ view, cols, rows, sort }: TableProps) => {
	const { userTid } = useLocal(["userTid"]);
	const { shown, pager } = usePages(rows, PAGE_SIZE);
	return (
		<>
			<Table
				columns={cols}
				rows={shown}
				rowKey={(row) => rowKey(row, view.season)}
				isSubject={(row) => teamOf(row, view.season).tid === userTid}
				sort={sort}
				dense
				empty={copy.playerStats.empty}
			/>
			{pager}
		</>
	);
};

const StatsPanel = (props: TableProps) => {
	const { view } = props;
	const route: Route = { ...view, team: teamSlug(view.team) };
	return (
		<Panel
			title={categoryName(view.statType)}
			actions={
				<Segmented
					label={copy.terms.games.label}
					items={SEASON_TYPES}
					value={view.playoffs}
					onChange={(playoffs) => goTo({ ...route, playoffs })}
				/>
			}
			flush
		>
			<StatsTable {...props} />
		</Panel>
	);
};

const chartRows = (view: StatsView, userTid: number): ChartRow[] =>
	view.players.map((row, i) => ({
		id: i,
		name: `${row.firstName} ${row.lastName}`,
		href: helpers.leagueUrl(["player", row.pid]),
		mine: teamOf(row, view.season).tid === userTid,
		value: (stat) => statValue(row, stat),
	}));

const measure = {
	label: (stat: string) => getCols([`stat:${stat}`])[0]!.title,
	name: (stat: string) => {
		const col = getCols([`stat:${stat}`])[0]!;
		return col.desc ?? col.title;
	},
	format: (stat: string, value: number) =>
		String(helpers.roundStat(value, stat)),
};

const StatsBody = ({ view }: { view: StatsView }) => {
	const { userTid } = useLocal(["userTid"]);
	const cols = columns(view);
	const { sort, rows } = useColumnSort(view.players, cols, {
		key: leadStat(view.statType),
		dir: "desc",
	});
	return (
		<>
			<StatCharts
				rows={chartRows(view, userTid)}
				stat={chartStat(sort.key, view.statType)}
				dir={sort.dir}
				pair={PAIRS[view.statType]}
				measure={measure}
			/>
			<StatsPanel view={view} cols={cols} rows={rows} sort={sort} />
		</>
	);
};

// One stat family at a time across the league, so a GM compares like with like and sorts by what matters for that group
const PlayerStats = (view: StatsView) => {
	useTitleBar({
		title: copy.playerStats.pageTitle,
		hideBar: true,
		jumpTo: true,
		jumpToSeason: view.season,
		dropdown: {
			fields: [
				{
					key: "team",
					options: {
						type: "teams",
						all: true,
						remainingPlayoffTeams: true,
						watch: true,
					},
					value: view.team,
				},
				{
					key: "season",
					options: { type: "seasons", career: true, all: true },
					value: view.season,
				},
				{
					key: "statType",
					options: dropdownOptions.statTypesAdv,
					value: view.statType,
				},
				{
					key: "playoffs",
					options: dropdownOptions.playoffsCombined,
					value: view.playoffs,
				},
			],
			view: "playerStats",
		},
	});
	const route: Route = { ...view, team: teamSlug(view.team) };
	return (
		<Page>
			<EntityHeader
				context={seasonLabel(view.season)}
				title={copy.playerStats.title}
				actions={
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
				}
				tabs={
					<Tabs
						items={[...CATEGORIES]}
						value={view.statType}
						onChange={(statType) => goTo({ ...route, statType })}
						label={copy.terms.statCategory.label}
					/>
				}
			/>
			<StatsBody key={view.statType} view={view} />
		</Page>
	);
};

export default PlayerStats;
