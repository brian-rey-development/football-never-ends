import type {
	CollegeFamily,
	CollegeRanking,
	CollegeSeason,
	CollegeStanding,
	CollegeTeam,
} from "@fne/college";
import { FAMILIES } from "@fne/college";
import type { FactGame } from "../../core/college/index.ts";
import type { Program, Ranked } from "../../../common/collegeWireTypes.ts";
import type { Tally } from "./types.ts";

export type Teams = CollegeTeam[];
export type ByCtid = Map<number, CollegeTeam>;
export type Ranks = Map<number, number>;

export const lookup = (teams: Teams): ByCtid =>
	new Map(teams.map((t) => [t.ctid, t]));

export const programOf = (byCtid: ByCtid, ctid: number): Program => ({
	ctid,
	abbrev: byCtid.get(ctid)?.abbrev ?? "",
	name: byCtid.get(ctid)?.name ?? "",
});

export const rankedOf = (
	byCtid: ByCtid,
	ranks: Ranks,
	ctid: number,
): Ranked => {
	const rank = ranks.get(ctid);
	return {
		...programOf(byCtid, ctid),
		...(rank === undefined ? {} : { rank }),
	};
};

const ranksOfRanking = (ranking: CollegeRanking | undefined): Ranks =>
	new Map((ranking?.teams ?? []).map((t, i) => [t.ctid, i + 1]));

export const ranksOf = (doc: CollegeSeason): Ranks =>
	ranksOfRanking(doc.rankings?.at(-1));

// The ranking a game was played under is the one the week before it left
export const ranksBefore = (doc: CollegeSeason, week: number): Ranks =>
	ranksOfRanking(doc.rankings?.find((r) => r.week === week - 1));

export const recordsOf = (doc: CollegeSeason) =>
	new Map((doc.standings ?? []).map((s) => [s.ctid, s]));

export type Tallies = Map<number, Tally>;

const bumped = (tallies: Tallies, ctid: number, won: boolean) => {
	const tally = tallies.get(ctid) ?? { won: 0, lost: 0 };
	tallies.set(ctid, {
		won: tally.won + Number(won),
		lost: tally.lost + Number(!won),
	});
};

// Every game counts, the postseason too, as the standings do
export const tallyGame = (tallies: Tallies, game: FactGame) => {
	bumped(tallies, game.home, game.homePts > game.awayPts);
	bumped(tallies, game.away, game.awayPts > game.homePts);
};

export const talliesThrough = (games: readonly FactGame[], week: number) => {
	const tallies: Tallies = new Map();
	for (const game of games) {
		if (game.week <= week) {
			tallyGame(tallies, game);
		}
	}
	return tallies;
};

export const tallyOf = (tallies: Tallies, ctid: number): Tally =>
	tallies.get(ctid) ?? { won: 0, lost: 0 };

export const blankRecord = (ctid: number): CollegeStanding => ({
	ctid,
	won: 0,
	lost: 0,
	confWon: 0,
	confLost: 0,
	pf: 0,
	pa: 0,
});

const TITLE_CASE_WORDS =
	/\b(Championship|First|Round|Quarterfinal|Semifinal)\b/g;

// Stored labels are in title case, and the interface writes sentence case
export const sentenceLabel = (label: string) =>
	label.replace(TITLE_CASE_WORDS, (word: string, _group: string, at: number) =>
		at === 0 ? word : word.toLowerCase(),
	);

export const familyName = (family: CollegeFamily | undefined) =>
	family === undefined ? "" : (FAMILIES[family]?.name ?? "");

export type Coaching = {
	coach: string;
	since: number;
	// Not kept for a coach who has gone, since only the regime in office holds one
	family: CollegeFamily | undefined;
};

// The coach of a season is the regime in office when it began, or the name its history line recorded when a new regime was hired after it
export const coachingOf = (team: CollegeTeam, season: number): Coaching => {
	const { regime } = team;
	if (regime.startSeason <= season) {
		return {
			coach: regime.coach,
			since: regime.startSeason,
			family: regime.family,
		};
	}
	const lines = team.history.filter((line) => line.season <= season);
	const latest = lines.toReversed();
	const coach = latest[0]?.coach ?? regime.coach;
	const changed = latest.findIndex((line) => line.coach !== coach);
	const run = changed < 0 ? latest : latest.slice(0, changed);
	return { coach, since: run.at(-1)?.season ?? season, family: undefined };
};
