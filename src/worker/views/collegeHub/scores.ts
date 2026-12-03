import type { CollegeSeason } from "@fne/college";
import type { FactGame, SeasonFacts } from "../../core/college/index.ts";
import { TITLE_WEEK } from "@fne/college";
import {
	lookup,
	ranksBefore,
	rankedOf,
	sentenceLabel,
	tallyGame,
	tallyOf,
	type ByCtid,
	type Ranks,
	type Tallies,
	type Teams,
} from "./shared.ts";
import type { GameRow, ScoresBody } from "./types.ts";

const NON_CONFERENCE = "Non-conference";
const BOWL_LABEL = "Bowl";
const SECTION = {
	titles: "Conference championships",
	playoff: "Playoff",
	bowls: "Bowls",
} as const;
const SECTION_ORDER: string[] = [
	SECTION.titles,
	SECTION.playoff,
	SECTION.bowls,
];

const sectionOf = (game: FactGame) => {
	if (game.week < TITLE_WEEK) {
		return undefined;
	}
	if (game.week === TITLE_WEEK) {
		return SECTION.titles;
	}
	return game.label === BOWL_LABEL ? SECTION.bowls : SECTION.playoff;
};

const confOf = (byCtid: ByCtid, ctid: number) =>
	byCtid.get(ctid)?.conference ?? "";

const kindOf = (byCtid: ByCtid, game: FactGame) => {
	if (game.label !== undefined) {
		return sentenceLabel(game.label);
	}
	return game.conference ? confOf(byCtid, game.home) : NON_CONFERENCE;
};

type Sources = { byCtid: ByCtid; ranks: Ranks; tallies: Tallies };

const sideOf = (
	{ byCtid, ranks, tallies }: Sources,
	ctid: number,
	pts: number,
) => ({
	...rankedOf(byCtid, ranks, ctid),
	...tallyOf(tallies, ctid),
	pts,
});

export const gameRow = (
	byCtid: ByCtid,
	ranks: Ranks,
	tallies: Tallies,
	game: FactGame,
): GameRow => {
	const section = sectionOf(game);
	const src = { byCtid, ranks, tallies };
	return {
		week: game.week,
		away: sideOf(src, game.away, game.awayPts),
		home: sideOf(src, game.home, game.homePts),
		kind: kindOf(byCtid, game),
		conferences: [
			...new Set([confOf(byCtid, game.home), confOf(byCtid, game.away)]),
		],
		...(section === undefined ? {} : { section }),
	};
};

const sectionRank = (row: GameRow) => SECTION_ORDER.indexOf(row.section ?? "");

const NEITHER_RANKED = 2;
const RANK_SPAN = 100;

// Two ranked programs first, one next, and the rest after them
const tierOf = (row: GameRow) =>
	Number(row.home.rank === undefined) + Number(row.away.rank === undefined);

// Better ranked games first, and between equals the one whose other side is ranked better
const rankScore = (row: GameRow) => {
	const ranks = [row.home.rank, row.away.rank].filter(
		(rank): rank is number => rank !== undefined,
	);
	return Math.min(...ranks) * RANK_SPAN + Math.max(...ranks);
};

const gamesByWeek = (games: FactGame[]) => {
	const weeks = new Map<number, FactGame[]>();
	for (const game of games) {
		weeks.set(game.week, [...(weeks.get(game.week) ?? []), game]);
	}
	return [...weeks].sort(([a], [b]) => a - b);
};

// The games with ranked programs lead each section, and the others follow in the order the standings use for conferences
const orderOf =
	(byCtid: ByCtid, conferences: string[]) => (a: GameRow, b: GameRow) => {
		const lead = sectionRank(a) - sectionRank(b) || tierOf(a) - tierOf(b);
		if (lead !== 0 || tierOf(a) === NEITHER_RANKED) {
			return (
				lead ||
				conferences.indexOf(confOf(byCtid, a.home.ctid)) -
					conferences.indexOf(confOf(byCtid, b.home.ctid))
			);
		}
		return rankScore(a) - rankScore(b);
	};

// Programs of each conference that did not play in the week, so a page that picks one conference counts its own
const byesOf = (teams: Teams, games: FactGame[]) => {
	const playing = new Set(games.flatMap((game) => [game.home, game.away]));
	const byes: Record<string, number> = {};
	for (const team of teams) {
		byes[team.conference] =
			(byes[team.conference] ?? 0) + Number(!playing.has(team.ctid));
	}
	return byes;
};

const conferencesOf = (teams: Teams) =>
	[...new Set(teams.map((t) => t.conference))].sort((a, b) =>
		a.localeCompare(b),
	);

type Order = (a: GameRow, b: GameRow) => number;

const weekOf = (
	teams: Teams,
	doc: CollegeSeason,
	order: Order,
	tallies: Tallies,
) => {
	const byCtid = lookup(teams);
	return ([week, games]: [number, FactGame[]]) => {
		const ranks = ranksBefore(doc, week);
		games.forEach((game) => tallyGame(tallies, game));
		const rows = games.map((game) => gameRow(byCtid, ranks, tallies, game));
		return { week, games: rows.toSorted(order), byes: byesOf(teams, games) };
	};
};

export const shapeScores = (
	teams: Teams,
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
): ScoresBody => {
	if (!facts || facts.games.length === 0) {
		return { tab: "scores", kept: false, conferences: [], weeks: [] };
	}
	const conferences = conferencesOf(teams);
	const order = orderOf(lookup(teams), conferences);
	return {
		tab: "scores",
		kept: true,
		conferences,
		weeks: gamesByWeek(facts.games).map(weekOf(teams, doc, order, new Map())),
	};
};
