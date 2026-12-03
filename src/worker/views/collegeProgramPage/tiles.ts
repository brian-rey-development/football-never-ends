import type { CollegeSeason, CollegeStanding, CollegeTeam } from "@fne/college";
import { type WeekResult } from "@fne/college";
import {
	prestigeRank,
	prestigeStars,
	titleCounts,
} from "../collegePrograms.ts";
import {
	type YardsPerGame,
	type DraftPicks,
	type ProgramTiles,
	FIRST_ROUND,
	standingOf,
} from "./types.ts";

export const perGame = (total: number, record: CollegeStanding) => {
	const games = record.won + record.lost;
	return games > 0 ? total / games : undefined;
};

const gainedAndAllowed = (yards: YardsPerGame | undefined) => ({
	yardsFor: yards?.offense,
	yardsAgainst: yards?.defense,
});

export const shapeTiles = (
	team: CollegeTeam,
	teams: readonly CollegeTeam[],
	doc: CollegeSeason,
	yards?: YardsPerGame,
	draftPicks?: DraftPicks,
): ProgramTiles => {
	const record = standingOf(doc, team.ctid);
	return {
		won: record.won,
		lost: record.lost,
		confWon: record.confWon,
		confLost: record.confLost,
		pointsFor: perGame(record.pf, record),
		pointsAgainst: perGame(record.pa, record),
		...gainedAndAllowed(yards),
		draftPicks,
		prestigeStars: prestigeStars(prestigeRank(team, teams), teams.length),
		prestigeRank: prestigeRank(team, teams),
		programs: teams.length,
		...titleCounts(team.history),
	};
};

const yardsIn = (lines: StatLines) =>
	lines.reduce(
		(sum, line) => sum + (line.stats.pssYds ?? 0) + (line.stats.rusYds ?? 0),
		0,
	);

type StatLines = WeekResult["games"][number]["lines"];

// Yards the program gained and the yards its opponents gained against it, over the games of these weeks
export const yardsPerGame = (
	ctid: number,
	weeks: readonly WeekResult[],
): YardsPerGame | undefined => {
	const games = weeks
		.flatMap((week) => week.games)
		.filter((game) => game.home === ctid || game.away === ctid);
	if (games.length === 0) {
		return undefined;
	}
	const average = (own: boolean) =>
		games.reduce(
			(sum, game) =>
				sum +
				yardsIn(game.lines.filter((line) => (line.ctid === ctid) === own)),
			0,
		) / games.length;
	return { offense: average(true), defense: average(false) };
};

export type DraftedFrom = {
	draft: { round: number };
	collegeCareer?: { ctid: number } | undefined;
};

// A class drafted before the college league has no college record, so it says nothing about any program
export const shapeDraftPicks = (
	ctid: number,
	classes: readonly DraftedFrom[],
): DraftPicks | undefined => {
	const drafted = classes.filter((p) => p.draft.round >= FIRST_ROUND);
	if (!drafted.some((p) => p.collegeCareer)) {
		return undefined;
	}
	const mine = drafted.filter((p) => p.collegeCareer?.ctid === ctid);
	return {
		total: mine.length,
		firstRound: mine.filter((p) => p.draft.round === FIRST_ROUND).length,
	};
};
