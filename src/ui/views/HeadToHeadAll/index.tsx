import { pct } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import {
	AnalyticsLayout,
	Button,
	EmptyState,
	Heatmap,
	Key,
	KeyItem,
	Panel,
	Segmented,
	TeamLabel,
	useViewState,
	type Column,
	type HeatCell,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import { SEASON_TYPES } from "../PlayerStats/model.ts";
import {
	gamesOf,
	matchupsOf,
	type Matchup,
	type MatrixTeam,
	type MatrixView,
} from "./model.ts";

const ALL_SEASONS = [
	{ value: "all" as const, label: copy.terms.allSeasons.label },
];
const EVEN = 0.5;

const goTo = (season: MatrixView["season"], type: MatrixView["type"]) =>
	navigateLeague(["head2head_all", season, type]);

const pageOf = (view: MatrixView, t: MatrixTeam) =>
	helpers.leagueUrl([
		"head2head",
		`${t.abbrev}_${t.tid}`,
		view.season,
		view.type,
	]);

const cellOf =
	(view: MatrixView, teams: MatrixTeam[]) =>
	(rowKey: string, colKey: string): HeatCell | undefined => {
		const row = teams.find((t) => String(t.tid) === rowKey);
		const col = teams.find((t) => String(t.tid) === colKey);
		const info = row && col && view.infoByTidByTid.get(row.tid)?.get(col.tid);
		if (!row || !col || row.tid === col.tid || !info) {
			return undefined;
		}
		return {
			value: info.winp,
			text: helpers.formatRecord(info),
			title: fill(copy.headToHeadAll.against, {
				team: row.abbrev,
				opponent: col.abbrev,
			}),
		};
	};

const rowsOf = (view: MatrixView, teams: MatrixTeam[], userTid: number) =>
	teams.map((t) => ({
		key: String(t.tid),
		subject: t.tid === userTid,
		label: <a href={pageOf(view, t)}>{t.abbrev}</a>,
	}));

const colsOf = (teams: MatrixTeam[]) =>
	teams.map((t) => ({
		key: String(t.tid),
		label: <span title={`${t.region} ${t.name}`}>{t.abbrev}</span>,
	}));

const TeamCell = ({
	view,
	team,
	teamInfoCache,
}: {
	view: MatrixView;
	team: MatrixTeam;
	teamInfoCache: readonly TeamInfo[];
}) => (
	<TeamLabel
		team={markOfInfo(teamInfoCache[team.tid])}
		name={`${team.region} ${team.name}`}
		href={pageOf(view, team)}
	/>
);

const matchupColumns = (
	view: MatrixView,
	teamInfoCache: readonly TeamInfo[],
): Column<Matchup>[] => [
	{
		key: "team",
		label: copy.headToHeadAll.columns.team,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (row) => row.team.abbrev,
		cell: (row) => (
			<TeamCell view={view} team={row.team} teamInfoCache={teamInfoCache} />
		),
	},
	{
		key: "opponent",
		label: copy.headToHeadAll.columns.opponent,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (row) => row.opponent.abbrev,
		cell: (row) => (
			<TeamCell view={view} team={row.opponent} teamInfoCache={teamInfoCache} />
		),
	},
	{
		key: "record",
		label: copy.headToHeadAll.columns.record,
		cell: (row) => helpers.formatRecord(row.record),
	},
	{
		key: "winp",
		label: copy.headToHeadAll.columns.winPct,
		sortValue: (row) => row.record.winp,
		cell: (row) => pct(row.record.winp),
	},
	{
		key: "games",
		label: copy.headToHeadAll.columns.games,
		sortValue: (row) => gamesOf(row.record),
		cell: (row) => gamesOf(row.record),
	},
];

type Toggle = { shown: boolean; flip: () => void } | undefined;

const GridActions = ({ yours, toggle }: { yours: boolean; toggle: Toggle }) => (
	<>
		{yours ? (
			<Key>
				<KeyItem kind="band" color="var(--accent)">
					{copy.headToHeadAll.yourTeam}
				</KeyItem>
			</Key>
		) : null}
		{toggle ? (
			<Button onClick={toggle.flip}>
				{toggle.shown
					? copy.headToHeadAll.hideFormer
					: copy.headToHeadAll.showFormer}
			</Button>
		) : null}
	</>
);

const GridPanel = ({
	view,
	teams,
	userTid,
	toggle,
}: {
	view: MatrixView;
	teams: MatrixTeam[];
	userTid: number;
	toggle: { shown: boolean; flip: () => void } | undefined;
}) => (
	<Panel
		title={copy.headToHeadAll.panelTitle}
		sub={copy.headToHeadAll.gridSub}
		actions={
			<GridActions
				yours={teams.some((t) => t.tid === userTid)}
				toggle={toggle}
			/>
		}
	>
		{teams.length === 0 || view.infoByTidByTid.size === 0 ? (
			<EmptyState>
				{view.season === "all"
					? copy.headToHeadAll.noGames
					: copy.headToHeadAll.noGamesSeason}
			</EmptyState>
		) : (
			<Heatmap
				label={copy.headToHeadAll.label}
				rows={rowsOf(view, teams, userTid)}
				cols={colsOf(teams)}
				cell={cellOf(view, teams)}
				scale={{ kind: "diverging", center: EVEN, extent: EVEN }}
				format={pct}
				legend={copy.headToHeadAll.legend}
			/>
		)}
	</Panel>
);

// Every team's record against every other, in a grid to read across a row and in a list to sort by the most lopsided pairs
const HeadToHeadAll = (view: MatrixView) => {
	const { userTid, teamInfoCache } = useLocal(["userTid", "teamInfoCache"]);
	const [showInactive, setShowInactive] = useViewState("showFormer", false);
	const hasInactive =
		view.season === "all" && view.teams.some((t) => t.disabled);
	const teams = showInactive
		? view.teams
		: view.teams.filter((t) => !t.disabled);
	const matchups = matchupsOf(view.infoByTidByTid, teams);
	const table = useLeagueTable({
		name: "head-to-head-matchups",
		columns: matchupColumns(view, teamInfoCache),
		rows: matchups,
		rowKey: (row) => row.key,
		isSubject: (row) =>
			row.team.tid === userTid || row.opponent.tid === userTid,
		initialSort: { key: "winp", dir: "desc" },
		rank: true,
		empty: copy.headToHeadAll.noMatchups,
	});
	return (
		<AnalyticsLayout
			header={{
				title: copy.headToHeadAll.title,
				context:
					view.season === "all"
						? copy.terms.allSeasons.label
						: fill(copy.league.shared.seasonOf, { season: view.season }),
				actions: (
					<SeasonSelect
						value={view.season}
						extra={ALL_SEASONS}
						onChange={(season) => goTo(season, view.type)}
					/>
				),
			}}
			controls={
				<Segmented
					label={copy.terms.games.label}
					items={SEASON_TYPES}
					value={view.type}
					onChange={(type) => goTo(view.season, type)}
				/>
			}
			chart={
				<GridPanel
					view={view}
					teams={teams}
					userTid={userTid}
					toggle={
						hasInactive
							? { shown: showInactive, flip: () => setShowInactive((s) => !s) }
							: undefined
					}
				/>
			}
		>
			<Panel
				title={copy.headToHeadAll.matchupsTitle}
				sub={fill(copy.headToHeadAll.matchupsSub, { count: matchups.length })}
				flush
			>
				{table.body}
			</Panel>
		</AnalyticsLayout>
	);
};

export default HeadToHeadAll;
