import type { View } from "@fne/contract";
import { PLAYER } from "../../../common/constants.ts";

export type PlayerRow = View<"exportPlayers">["players"][number];

// A player on one of the two lists, with his place on the export list
export type Listed = { p: PlayerRow; n: number };

export type Entry = { p: PlayerRow; season: number };

export const ALL_POSITIONS = "all";

export const ALL_TEAMS = "all";

export type Filters = { query: string; pos: string; team: number | "all" };

export const INITIAL_FILTERS: Filters = {
	query: "",
	pos: ALL_POSITIONS,
	team: ALL_TEAMS,
};

export const nameOf = (p: PlayerRow) => `${p.firstName} ${p.lastName}`;

export const matchesFilters = (p: PlayerRow, filters: Filters) =>
	(filters.pos === ALL_POSITIONS || p.ratings.pos === filters.pos) &&
	(filters.team === ALL_TEAMS || p.tid === filters.team) &&
	nameOf(p).toLowerCase().includes(filters.query.trim().toLowerCase());

export const showsRatings = (p: PlayerRow, challengeNoRatings: boolean) =>
	!challengeNoRatings || p.tid === PLAYER.RETIRED;

export const positionsOf = (players: readonly PlayerRow[]) =>
	[...new Set(players.map((p) => p.ratings.pos))].toSorted();

export const listed = (players: readonly PlayerRow[]): Listed[] =>
	players.map((p, i) => ({ p, n: i + 1 }));

export const withPids = (set: ReadonlySet<number>, pids: Iterable<number>) =>
	new Set([...set, ...pids]);

export const withoutPids = (
	set: ReadonlySet<number>,
	pids: Iterable<number>,
) => {
	const drop = new Set(pids);
	return new Set([...set].filter((pid) => !drop.has(pid)));
};
