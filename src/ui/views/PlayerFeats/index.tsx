import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { navigateLeague } from "../../util/links.ts";
import { ExplorerLayout, FilterBar, Panel, Text, type Column } from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { featText, gameTypeText, type Feat, type FeatsView } from "./model.ts";

const TEAM_CHOICES = [
	{ value: "all" as const, label: copy.terms.allTeams.label },
	{ value: "watch" as const, label: copy.terms.watchlist.label },
];
const SEASON_CHOICES = [
	{ value: "all" as const, label: copy.terms.allSeasons.label },
];

const goTo = (team: string, season: FeatsView["season"]) =>
	navigateLeague(["player_feats", team, season]);

const gameUrl = (f: Feat) =>
	helpers.leagueUrl([
		"game_log",
		f.type === "allStar" ? "special" : `${f.abbrev}_${f.tid}`,
		f.season,
		f.gid,
	]);

const columns = (stats: readonly string[]): Column<Feat>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (f) => f.name,
		cell: (f) => (
			<PlayerCell pid={f.pid} name={f.name} sub={[f.pos, f.abbrev]} />
		),
	},
	{
		key: "season",
		label: copy.terms.season.label,
		sortValue: (f) => f.gid,
		cell: (f) => f.season,
	},
	{
		key: "feat",
		label: copy.playerFeats.columns.line,
		align: "left",
		wrap: true,
		cell: (f) => featText(f, stats),
	},
	{
		key: "game",
		label: copy.playerFeats.columns.game,
		align: "left",
		sortValue: (f) => f.gid,
		cell: (f) => (
			<>
				<a href={gameUrl(f)}>{`${f.result} ${f.score}`}</a>
				<Text tone="sub">
					{[
						f.oppAbbrev
							? fill(copy.players.shared.matchup, {
									venue: copy.players.shared.venue.home,
									opp: f.oppAbbrev,
								})
							: "",
						gameTypeText(f.type),
					]
						.filter(Boolean)
						.join(", ")}
				</Text>
			</>
		),
	},
];

const seasonContext = (season: FeatsView["season"]) =>
	season === "all"
		? copy.terms.allSeasons.label
		: fill(copy.players.shared.seasonContext, { season });

// The biggest single-game lines, newest first: 400 passing yards, 200 rushing yards, four sacks
const PlayerFeats = (view: FeatsView) => {
	const { userTid } = useLocal(["userTid"]);
	const search = useNameSearch(
		view.feats,
		(f) => f.name,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: "player-feats",
		columns: columns(view.stats),
		rows: search.rows,
		rowKey: (f) => f.fid,
		isSubject: (f) => f.tid === userTid,
		initialSort: { key: "season", dir: "desc" },
		resetKey: search.query,
		empty: copy.playerFeats.empty,
	});
	return (
		<ExplorerLayout
			header={{
				title: copy.playerFeats.title,
				context: seasonContext(view.season),
				meta: copy.playerFeats.details,
				actions: (
					<>
						<TeamSelect
							value={view.team}
							extra={TEAM_CHOICES}
							onChange={(_, slug) => goTo(slug, view.season)}
						/>
						<SeasonSelect
							value={view.season}
							extra={SEASON_CHOICES}
							onChange={(season) => goTo(String(view.team), season)}
						/>
					</>
				),
			}}
			filters={<FilterBar search={search.search} />}
		>
			<Panel
				title={copy.playerFeats.panelTitle}
				sub={fill(copy.playerFeats.count, { count: search.rows.length })}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

export default PlayerFeats;
