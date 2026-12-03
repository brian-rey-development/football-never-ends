import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { countText } from "../../../common/countText.ts";
import { navigateLeague } from "../../util/links.ts";
import {
	Table,
	EntityHeader,
	Page,
	Panel,
	usePages,
	type Column,
	Text,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { featText, gameTypeText, type Feat, type FeatsView } from "./model.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";

const PAGE = 50;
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
		cell: (f) => (
			<PlayerCell pid={f.pid} name={f.name} sub={[f.pos, f.abbrev]} />
		),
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
						f.season,
						gameTypeText(f.type),
					]
						.filter(Boolean)
						.join(", ")}
				</Text>
			</>
		),
	},
];

// The biggest single-game lines, newest first: 400 passing yards, 200 rushing yards, four sacks
const PlayerFeats = (view: FeatsView) => {
	useTitleBar({
		title: copy.playerFeats.pageTitle,
		dropdown: {
			fields: [
				{
					key: "team",
					options: { type: "teams", all: true, watch: true },
					value: view.team,
				},
				{
					key: "season",
					options: { type: "seasons", all: true },
					value: view.season,
				},
			],
			view: "playerFeats",
		},
		hideBar: true,
	});
	const { userTid } = useLocal(["userTid"]);
	const { shown, pager } = usePages(view.feats, PAGE);
	return (
		<Page>
			<EntityHeader
				context={
					view.season === "all"
						? copy.terms.allSeasons.label
						: fill(copy.players.shared.seasonContext, { season: view.season })
				}
				title={copy.playerFeats.title}
				details={[copy.playerFeats.details]}
				actions={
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
				}
			/>
			<Panel
				title={copy.playerFeats.panelTitle}
				meta={countText(view.feats.length, copy.players.shared.units.game)}
				flush
			>
				<Table
					columns={columns(view.stats)}
					rows={shown}
					rowKey={(f) => f.fid}
					isSubject={(f) => f.tid === userTid}
					empty={copy.playerFeats.empty}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default PlayerFeats;
