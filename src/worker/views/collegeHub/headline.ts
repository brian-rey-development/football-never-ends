import type {
	CollegePostGame,
	CollegeSeason,
	CollegeStanding,
} from "@fne/college";
import type { FactGame, SeasonFacts } from "../../core/college/index.ts";
import { SEASON_WEEKS } from "@fne/college";
import {
	blankRecord,
	lookup,
	ranksBefore,
	rankedOf,
	recordsOf,
	type ByCtid,
	type Ranks,
	type Teams,
	sentenceLabel,
} from "./shared.ts";
import type { Headline, HeadlineSide } from "./types.ts";

const NOT_RANKED = Number.POSITIVE_INFINITY;

const NO_RANKS: Ranks = new Map();

const sideOf = (
	byCtid: ByCtid,
	ranks: Ranks,
	record: CollegeStanding,
	pts: number,
	seed?: number,
): HeadlineSide => ({
	...rankedOf(byCtid, ranks, record.ctid),
	pts,
	won: record.won,
	lost: record.lost,
	...(seed === undefined || seed < 1 ? {} : { seed }),
});

// The national championship final once it is played, the one game a finished season leads with
export const shapeHeadline = (
	teams: Teams,
	doc: CollegeSeason,
): Headline | undefined => {
	const { postseason } = doc;
	const final = postseason?.playoff.rounds
		.flat()
		.find((game: CollegePostGame) => game.week === SEASON_WEEKS && game.score);
	if (!postseason || postseason.champion === undefined || !final?.score) {
		return undefined;
	}
	const byCtid = lookup(teams);
	const records = recordsOf(doc);
	const seedOf = (ctid: number) => postseason.playoff.seeds.indexOf(ctid) + 1;
	const side = (ctid: number, pts: number) =>
		sideOf(
			byCtid,
			NO_RANKS,
			records.get(ctid) ?? blankRecord(ctid),
			pts,
			seedOf(ctid),
		);
	return {
		championship: true,
		week: final.week,
		label: final.label,
		home: side(final.home, final.score[0]),
		away: side(final.away, final.score[1]),
	};
};

const rankOf = (ranks: Ranks, ctid: number) => ranks.get(ctid) ?? NOT_RANKED;

// Both sides ranked beats one, and a pair of better ranks beats a worse pair
const interest = (ranks: Ranks, game: FactGame): [number, number] => {
	const [home, away] = [rankOf(ranks, game.home), rankOf(ranks, game.away)];
	const ranked = Number(home !== NOT_RANKED) + Number(away !== NOT_RANKED);
	const best = Math.min(home, away);
	return ranked === 2 ? [0, home + away] : [ranked === 1 ? 1 : 2, best];
};

const byInterest = (ranks: Ranks, teams: Teams) => {
	const prestige = new Map(teams.map((t) => [t.ctid, t.prestige]));
	const weight = (game: FactGame) =>
		(prestige.get(game.home) ?? 0) + (prestige.get(game.away) ?? 0);
	return (a: FactGame, b: FactGame) => {
		const [tierA, valueA] = interest(ranks, a);
		const [tierB, valueB] = interest(ranks, b);
		return tierA - tierB || valueA - valueB || weight(b) - weight(a);
	};
};

const latestWeek = (doc: CollegeSeason, facts: SeasonFacts | undefined) =>
	(facts?.games ?? []).filter((game) => game.week === doc.revealedWeek);

const TOP_GAMES = 8;

// The latest week's games the most people would ask about: ranked matchups first, then the better ranks, then the bigger programs
export const shapeTopGames = (
	teams: Teams,
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
): Headline[] => {
	const ranks = ranksBefore(doc, doc.revealedWeek ?? 0);
	const byCtid = lookup(teams);
	const records = recordsOf(doc);
	const side = (ctid: number, pts: number) =>
		sideOf(byCtid, ranks, records.get(ctid) ?? blankRecord(ctid), pts);
	return latestWeek(doc, facts)
		.toSorted(byInterest(ranks, teams))
		.slice(0, TOP_GAMES)
		.map((game) => ({
			championship: false,
			week: game.week,
			...(game.label === undefined ? {} : { label: sentenceLabel(game.label) }),
			home: side(game.home, game.homePts),
			away: side(game.away, game.awayPts),
		}));
};
