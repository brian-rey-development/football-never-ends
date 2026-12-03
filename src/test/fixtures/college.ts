import type {
	CollegeRegime,
	CollegeSeason,
	CollegeStanding,
	CollegeTeam,
	CollegeTeamSeason,
} from "@fne/college";
import type { SeasonFacts } from "../../worker/core/college/io/facts.ts";

export const COLLEGE_SEASON = 2027;
const DEFAULT_PRESTIGE = 50;
const DEFAULT_LEVEL = 50;
const POINTS_FOR_PER_WIN = 10;
const POINTS_AGAINST_PER_LOSS = 7;
const POLL_TOP_RATING = 20;

type FactGame = SeasonFacts["games"][number];

export const lineOf = (
	season: number,
	won: number,
	lost: number,
	rest: Partial<CollegeTeamSeason> = {},
): CollegeTeamSeason => ({
	season,
	won,
	lost,
	confWon: 0,
	confLost: 0,
	rank: 40,
	level: DEFAULT_LEVEL,
	coach: "Owen Miller",
	...rest,
});

export const teamOf = (
	ctid: number,
	abbrev: string = `T${ctid}`,
	rest: Partial<CollegeTeam> = {},
): CollegeTeam => ({
	ctid,
	name: `School ${abbrev}`,
	abbrev,
	conference: "ACC",
	division: "North",
	state: "Texas",
	prestige: DEFAULT_PRESTIGE,
	coachingLevel: DEFAULT_LEVEL,
	regime: {
		coach: "Owen Miller",
		startSeason: 2025,
		family: "airRaid",
	} as CollegeRegime,
	history: [],
	...rest,
});

export const standingOf = (
	ctid: number,
	won: number,
	lost: number,
	confWon: number,
	confLost: number,
	pf = POINTS_FOR_PER_WIN * won,
	pa = POINTS_AGAINST_PER_LOSS * lost,
): CollegeStanding => ({ ctid, won, lost, confWon, confLost, pf, pa });

export const seasonDocOf = (
	rest: Partial<CollegeSeason> = {},
): CollegeSeason => ({
	season: COLLEGE_SEASON,
	offseasonStep: 0,
	nextPid: 1,
	...rest,
});

export const rankingOf = (week: number, ctids: number[]) => ({
	week,
	teams: ctids.map((ctid, i) => ({ ctid, rating: POLL_TOP_RATING - i })),
});

export const gameOf = (
	week: number,
	home: number,
	away: number,
	homePts: number,
	awayPts: number,
	rest: Partial<FactGame> = {},
): FactGame => ({
	week,
	home,
	away,
	homePts,
	awayPts,
	conference: false,
	neutral: false,
	...rest,
});

export const factsOf = (
	games: FactGame[],
	extra: Partial<SeasonFacts> = {},
): SeasonFacts => ({
	season: COLLEGE_SEASON,
	week: Math.max(0, ...games.map((x) => x.week)),
	games,
	teams: new Map(),
	players: new Map(),
	...extra,
});
