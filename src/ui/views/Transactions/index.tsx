import { navigateLeague } from "../../util/links.ts";
import { ExplorerLayout, FilterBar, Panel, Tabs, type Column } from "@fne/ui";
import { countText } from "../../../common/countText.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect, teamSlug } from "../../components/TeamSelect.tsx";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import type { TeamInfo } from "../../util/teamMark.ts";
import {
	MOVE_LABEL,
	MOVE_TYPES,
	countsByType,
	moveName,
	moveTypeOf,
	type Move,
	type TransactionsView,
} from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";

const TEAM_CHOICES = [
	{ value: "all" as const, label: copy.terms.allTeams.label },
	{ value: "watch" as const, label: copy.terms.watchlist.label },
];

const SEASON_CHOICES = [
	{ value: "all" as const, label: copy.terms.allSeasons.label },
];

type Route = { team: string; season: number | "all"; type: string };

const goTo = ({ team, season, type }: Route) =>
	navigateLeague(["transactions", team, season, type]);

const scopeName = (view: TransactionsView, teams: readonly TeamInfo[]) => {
	if (typeof view.team === "number") {
		const info = teams[view.team];
		return info ? `${info.region} ${info.name}` : copy.transactions.team;
	}
	return view.team === "watch"
		? copy.terms.watchlist.label
		: copy.transactions.league;
};

const teamAbbrev = (move: Move, teams: readonly TeamInfo[]) => {
	const tid = move.tids?.[0];
	return tid === undefined ? "" : (teams[tid]?.abbrev ?? "");
};

const columns = (teams: readonly TeamInfo[]): Column<Move>[] => [
	{
		key: "when",
		label: copy.terms.season.label,
		sortValue: (move) => move.eid,
		cell: (move) => move.season,
	},
	{
		key: "kind",
		label: copy.transactions.kind,
		align: "left",
		ascendingFirst: true,
		sortValue: (move) => MOVE_LABEL[move.type] ?? move.type,
		cell: (move) => MOVE_LABEL[move.type] ?? move.type,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (move) => teamAbbrev(move, teams),
		cell: (move) => {
			const tid = move.tids?.[0];
			return tid === undefined ? null : (
				<TeamCell tid={tid} name="abbrev" season={move.season} />
			);
		},
	},
	{
		key: "move",
		label: copy.transactions.move,
		align: "left",
		fill: true,
		wrap: true,
		cell: (move) => <SafeHtml dirty={move.text} />,
	},
];

// Every roster move in one dated list, filtered by team, season and kind, so a GM can trace how a rival was built
const Transactions = (view: TransactionsView) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const type = moveTypeOf(view.eventType);
	const route: Route = {
		team: teamSlug(view.team),
		season: view.season,
		type,
	};
	const search = useNameSearch(
		view.events,
		moveName,
		copy.transactions.findMove,
	);
	const table = useLeagueTable({
		name: "transactions",
		columns: columns(teamInfoCache),
		rows: search.rows,
		rowKey: (move) => move.eid,
		initialSort: { key: "when", dir: "desc" },
		resetKey: `${view.team}|${view.season}|${type}|${search.query}`,
		empty: EMPTY.filtered(copy.transactions.moves.toLowerCase()),
	});
	return (
		<ExplorerLayout
			header={{
				title: copy.transactions.pageTitle,
				context: scopeName(view, teamInfoCache),
				facts:
					type === "all" && view.events.length > 0
						? countsByType(view.events)
						: undefined,
				actions: (
					<>
						<TeamSelect
							value={view.team}
							extra={TEAM_CHOICES}
							onChange={(_, team) => goTo({ ...route, team })}
						/>
						<SeasonSelect
							value={view.season}
							extra={SEASON_CHOICES}
							onChange={(season) => goTo({ ...route, season })}
						/>
					</>
				),
				tabs: (
					<Tabs
						label={copy.transactions.kindsLabel}
						items={MOVE_TYPES}
						value={type}
						onChange={(next) => goTo({ ...route, type: next })}
					/>
				),
			}}
			filters={<FilterBar search={search.search} />}
		>
			<Panel
				title={copy.transactions.moves}
				sub={countText(search.rows.length, copy.transactions.noun)}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

export default Transactions;
