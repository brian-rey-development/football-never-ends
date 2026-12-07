import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import { rankTrend, type Trend } from "@fne/ui";

export type TeamStatsView = View<"teamStats">;
export type TeamRow = TeamStatsView["teams"][number];
export type Side = "team" | "opponent";

export const CATEGORIES = [
	{ id: "summary", label: copy.teamStats.categories.summary },
	{ id: "passing", label: copy.terms.passing.label },
	{ id: "rushingReceiving", label: copy.teamStats.categories.rushingReceiving },
	{ id: "blocking", label: copy.terms.blocking.label },
	{ id: "defense", label: copy.terms.defense.label },
	{ id: "scoring", label: copy.teamStats.categories.scoring },
	{ id: "kicking", label: copy.terms.kicking.label },
	{ id: "punting", label: copy.teamStats.categories.punting },
	{ id: "returns", label: copy.terms.returns.label },
	{ id: "advanced", label: copy.teamStats.categories.advanced },
] as const;

export const SIDES: { id: Side; label: string }[] = [
	{ id: "team", label: copy.terms.team.label },
	{ id: "opponent", label: copy.teamStats.opponents },
];

const OPPONENT = "opponent";

export const sideOf = (teamOpponent: string): Side =>
	teamOpponent.startsWith(OPPONENT) ? "opponent" : "team";

export const categoryOf = (teamOpponent: string) => {
	if (!teamOpponent.startsWith(OPPONENT)) {
		return teamOpponent;
	}
	const rest = teamOpponent.slice(OPPONENT.length);
	return rest.charAt(0).toLowerCase() + rest.slice(1);
};

export const tableKey = (category: string, side: Side) =>
	side === "team"
		? category
		: `${OPPONENT}${category.charAt(0).toUpperCase()}${category.slice(1)}`;

export const categoryLabel = (teamOpponent: string) => {
	const label =
		CATEGORIES.find((c) => c.id === categoryOf(teamOpponent))?.label ??
		teamOpponent;
	return sideOf(teamOpponent) === "opponent"
		? fill(copy.teamStats.allowed, { label })
		: label;
};

// Opponent stats share a column definition with the team stat they mirror
export const colKey = (stat: string) =>
	stat.startsWith("opp")
		? `stat:${stat.charAt(3).toLowerCase()}${stat.slice(4)}`
		: `stat:${stat}`;

type Values = Record<string, unknown>;

export const statOf = (
	row: Pick<TeamRow, "stats" | "seasonAttrs">,
	stat: string,
) => {
	const value = Object.hasOwn(row.stats, stat)
		? (row.stats as Values)[stat]
		: (row.seasonAttrs as Values)[stat];
	return typeof value === "number" ? value : undefined;
};

// allStats lists every team's value best first, so the index is the league rank
const leagueRank = (view: TeamStatsView, t: TeamRow, stat: string) => {
	const value = statOf(t, stat);
	const index =
		value === undefined ? -1 : (view.allStats[stat]?.indexOf(value) ?? -1);
	return index < 0 ? undefined : index + 1;
};

export const trendOfStat = (
	view: TeamStatsView,
	t: TeamRow,
	stat: string,
): Trend => {
	const rank = leagueRank(view, t, stat);
	return rank === undefined ? "neutral" : rankTrend(rank, view.teams.length);
};

export const teamName = (t: TeamRow) =>
	`${t.seasonAttrs.region} ${t.seasonAttrs.name}`;

// The table each family opens on, so the rank column answers who leads that family
const LEAD_STAT: Record<string, string> = {
	summary: "pts",
	passing: "pssYds",
	rushingReceiving: "rusYds",
	blocking: "pbwr",
	defense: "defSk",
	scoring: "pts",
	kicking: "fgPct",
	punting: "pntYdsPerAtt",
	returns: "allPurposeYds",
	advanced: "drbEpaPer",
};

const sideKey = (stat: string, side: Side) =>
	side === "team" ? stat : `opp${stat.charAt(0).toUpperCase()}${stat.slice(1)}`;

const RECORD_SORT = { key: "won", dir: "desc" } as const;

// Opponent tables read best first, which for what a defense allows is the lowest value. A family whose lead stat is not in the table opens on record
export const initialSort = (
	teamOpponent: string,
	stats: readonly string[],
): { key: string; dir: "asc" | "desc" } => {
	const side = sideOf(teamOpponent);
	const stat = sideKey(LEAD_STAT[categoryOf(teamOpponent)] ?? "pts", side);
	return stats.includes(stat)
		? { key: stat, dir: side === "team" ? "desc" : "asc" }
		: RECORD_SORT;
};
