import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import { navigateLeague, playerUrl, teamUrl } from "../../util/links.ts";
import { useState } from "react";
import { getCols } from "../../util/getCols.ts";
import {
	ButtonLink,
	Table,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	Segmented,
	Select,
	type Column,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import {
	outcomeOf,
	statGroups,
	type GameLogView,
	type LoggedGame,
	type StatGroup,
} from "./model.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";

const OUTCOME_CLASS: Record<string, string> = { W: "ds-win", L: "ds-loss" };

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
				className={OUTCOME_CLASS[outcomeOf(g)]}
				href={helpers.leagueUrl([
					"game_log",
					g.tid < 0 ? "special" : `${g.abbrev}_${g.tid}`,
					view.season,
					g.gid,
				])}
			>
				{g.result}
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

// Every game the player appeared in for one season, one stat family at a time
const PlayerGameLog = (view: GameLogView) => {
	useTitleBar({
		title: view.player.name,
		customMenu: view.customMenu,
		dropdown: {
			fields: [
				{
					key: "profile",
					options: dropdownOptions.playerProfile,
					value: "gameLog",
				},
				{
					key: "season",
					options: view.seasonsWithStats.map((season) => ({
						key: season,
						label: String(season),
					})),
					value: view.season,
					buttons: "reverse",
				},
			],
			urlOverride: ({ profile, season }) =>
				profile === "gameLog"
					? ["player_game_log", view.player.pid, season]
					: ["player", view.player.pid],
		},
		hideBar: true,
	});
	const groups = statGroups(view.stats, view.superCols);
	const [chosen, setChosen] = useState(groups[0]?.name ?? "");
	const group = groups.find((g) => g.name === chosen) ?? groups[0];
	return (
		<Page>
			<EntityHeader
				context={fill(copy.playerGameLog.context, { season: view.season })}
				title={view.player.name}
				facts={[
					{ label: copy.terms.position.label, value: view.bestPos },
					{ label: copy.terms.team.label, value: view.teamName },
				].filter((pair) => pair.value)}
				actions={
					<>
						<SeasonPicker view={view} />
						<ButtonLink href={playerUrl(view.player.pid)}>
							{copy.playerGameLog.profile}
						</ButtonLink>
					</>
				}
				tabs={
					groups.length > 1 ? (
						<Segmented
							label={copy.playerGameLog.statFamily}
							items={groups.map((g) => ({ id: g.name, label: g.name }))}
							value={group?.name ?? ""}
							onChange={setChosen}
						/>
					) : undefined
				}
			/>
			<GameLogBody view={view} group={group} />
		</Page>
	);
};

export default PlayerGameLog;
