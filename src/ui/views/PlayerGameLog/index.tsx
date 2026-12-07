import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import { navigateLeague, playerUrl, teamUrl } from "../../util/links.ts";
import { getCols } from "../../util/getCols.ts";
import {
	ButtonLink,
	Table,
	EmptyState,
	ExplorerLayout,
	FilterBar,
	Panel,
	Segmented,
	Select,
	Text,
	type Column,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import {
	outcomeOf,
	type GameLogView,
	type LoggedGame,
	type StatGroup,
} from "./model.ts";
import { useGameLogState } from "./useGameLogState.ts";

const OUTCOME_TONE: Record<string, "win" | "loss"> = { W: "win", L: "loss" };

type Row = LoggedGame & { n: number };

const gameColumns = (view: GameLogView): Column<Row>[] => [
	{ key: "n", label: copy.playerGameLog.columns.game, cell: (g) => g.n },
	{
		key: "opp",
		label: copy.terms.opponent.label,
		align: "left",
		cell: (g) => (
			<>
				{g.away
					? copy.players.shared.venue.away
					: copy.players.shared.venue.home}{" "}
				<a href={teamUrl("roster", g.oppTid, view.season)}>{g.oppAbbrev}</a>
			</>
		),
	},
	{
		key: "result",
		label: copy.terms.result.label,
		align: "left",
		cell: (g) => (
			<a
				href={helpers.leagueUrl([
					"game_log",
					g.tid < 0 ? "special" : `${g.abbrev}_${g.tid}`,
					view.season,
					g.gid,
				])}
			>
				<Text tone={OUTCOME_TONE[outcomeOf(g)]}>{g.result}</Text>
			</a>
		),
	},
];

const statColumns = (group: StatGroup): Column<Row>[] =>
	getCols(group.stats.map((stat) => `stat:${stat}`)).map((col, i) => {
		const stat = group.stats[i]!;
		return {
			key: stat,
			label: col.title,
			tip: col.desc,
			cell: (g) =>
				g.stats[stat] === undefined
					? ""
					: helpers.roundStat(g.stats[stat], stat, true),
		};
	});

const GamesPanel = ({
	view,
	title,
	games,
	group,
}: {
	view: GameLogView;
	title: string;
	games: LoggedGame[];
	group: StatGroup;
}) =>
	games.length === 0 ? null : (
		<Panel
			title={title}
			meta={countText(games.length, copy.players.shared.units.game)}
			flush
		>
			<Table
				columns={[...gameColumns(view), ...statColumns(group)]}
				rows={games.map((g, i) => ({ ...g, n: i + 1 }))}
				rowKey={(g) => g.gid}
				dense
			/>
		</Panel>
	);

const SeasonPicker = ({ view }: { view: GameLogView }) => (
	<Select
		aria-label={copy.terms.season.label}
		value={view.season}
		onChange={(event) =>
			navigateLeague(["player_game_log", view.player.pid, event.target.value])
		}
	>
		{view.seasonsWithStats.map((season) => (
			<option key={season} value={season}>
				{season}
			</option>
		))}
	</Select>
);

const GameLogBody = ({
	view,
	group,
}: {
	view: GameLogView;
	group: StatGroup | undefined;
}) =>
	!group || view.gameLog.length === 0 ? (
		<Panel>
			<EmptyState>
				{fill(copy.playerGameLog.empty, { season: view.season })}
			</EmptyState>
		</Panel>
	) : (
		<>
			<GamesPanel
				view={view}
				title={copy.terms.regularSeason.label}
				games={view.gameLog.filter((g) => !g.playoffs)}
				group={group}
			/>
			<GamesPanel
				view={view}
				title={copy.terms.playoffs.label}
				games={view.gameLog.filter((g) => g.playoffs)}
				group={group}
			/>
		</>
	);

const FamilyFilter = ({
	groups,
	group,
	onChange,
}: {
	groups: StatGroup[];
	group: StatGroup | undefined;
	onChange: (name: string) => void;
}) =>
	groups.length > 1 ? (
		<FilterBar>
			<Segmented
				label={copy.playerGameLog.statFamily}
				items={groups.map((g) => ({ id: g.name, label: g.name }))}
				value={group?.name ?? ""}
				onChange={onChange}
			/>
		</FilterBar>
	) : undefined;

const factsOf = (view: GameLogView) =>
	[
		{ label: copy.terms.position.label, value: view.bestPos },
		{ label: copy.terms.team.label, value: view.teamName },
	].filter((pair) => pair.value);

// Every game the player appeared in for one season, one stat family at a time
const PlayerGameLog = (view: GameLogView) => {
	const { groups, group, setChosen } = useGameLogState(view);
	return (
		<ExplorerLayout
			header={{
				context: fill(copy.playerGameLog.context, { season: view.season }),
				title: view.player.name,
				facts: factsOf(view),
				actions: (
					<>
						<SeasonPicker view={view} />
						<ButtonLink href={playerUrl(view.player.pid)}>
							{copy.playerGameLog.profile}
						</ButtonLink>
					</>
				),
			}}
			filters={
				<FamilyFilter groups={groups} group={group} onChange={setChosen} />
			}
		>
			<GameLogBody view={view} group={group} />
		</ExplorerLayout>
	);
};

export default PlayerGameLog;
