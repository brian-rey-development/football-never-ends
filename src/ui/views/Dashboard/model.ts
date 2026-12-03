import type { View } from "@fne/contract";
import { sortRows, type MarkTeam, type SortDir, type SortValue } from "@fne/ui";
import { difficultyText } from "./difficulty.ts";

export type League = View<"dashboard">["leagues"][number];

const ABBREV_LENGTH = 3;

export const teamName = (l: League) => `${l.teamRegion} ${l.teamName}`;

// The league list keeps no abbreviation, so a team without a logo is marked with the start of its name
export const markOf = (l: League): MarkTeam => ({
	abbrev: (l.teamName ?? "").slice(0, ABBREV_LENGTH).toUpperCase(),
	imgURL: l.imgURL,
});

export const seasonsPlayed = (l: League) =>
	l.startingSeason !== undefined && l.season !== undefined
		? 1 + l.season - l.startingSeason
		: undefined;

const time = (date: Date | undefined) => date?.getTime?.() ?? 0;

export type SortKey = "lastPlayed" | "league" | "created";

type LeagueSort = { dir: SortDir; value: (l: League) => SortValue };

// The league list sorts by one of three choices, so each carries its own direction and value
const LEAGUE_SORTS: Record<SortKey, LeagueSort> = {
	lastPlayed: { dir: "desc", value: (l) => time(l.lastPlayed) },
	league: { dir: "asc", value: (l) => l.name },
	created: { dir: "desc", value: (l) => time(l.created) },
};

export const sortLeagues = (leagues: League[], key: SortKey) => {
	const { dir, value } = LEAGUE_SORTS[key];
	return sortRows(leagues, { key, dir }, value);
};

// Starred leagues stay on top whatever the sort, since that is what a star is for
export const starredFirst = (leagues: League[]) =>
	leagues.toSorted((a, b) => Number(!!b.starred) - Number(!!a.starred));

export const difficultyLabel = (l: League) =>
	l.difficulty === undefined ? "" : difficultyText(l.difficulty);
