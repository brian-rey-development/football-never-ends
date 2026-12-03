import type { makeGetPregameWinProbability } from "@fne/football";
import type {
	PlayInTournament,
	PlayoffSeries,
} from "../../../../common/types/playoffs.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import type { TeamSeasonRecord } from "../getHypotheticalTeam.ts";

// A team's ovr by day, which only changes when an injured player gets healthier. ovr is for today, and each change applies from its day on, counting days from today.
export type OvrByDay = {
	changes: { day: number; ovr: number }[];
	ovr: number;
};

export type TeamOddsTeam = {
	clinchedPlayoffs?: TeamSeason["clinchedPlayoffs"];

	// For playoff games. Regular season games have their own ovrs in RemainingGame.
	playoffsOvrs: OvrByDay;

	teamSeason: TeamSeasonRecord;
};

// A regular season game left, with each team's ovr on the day of the game, since injured players heal during the season
export type RemainingGame = {
	away: number;
	awayOvr: number;
	home: number;
	homeOvr: number;
};

// resolved means prob comes from the state of the game, not from a simulation
type Odds = { prob: number; resolved?: boolean };

export type TeamOdds = Record<number, { playoffs: Odds; title: Odds }>;

export type Bracket = Pick<
	PlayoffSeries,
	"currentRound" | "playIns" | "series"
>;

export type PlayInGame = PlayInTournament[number];

export type Matchup = Bracket["series"][number][number];

export type SimInfo = {
	byConf: number | false;
	// day is days from today
	getGameProb: (
		home: number,
		away: number,
		neutral: boolean,
		day: number,
	) => number;

	numDaysUntilPlayoffs: number;
	numGamesPlayoffSeries: number[];
	random: () => number;

	// Higher is better. For when the seeds of 2 teams are not comparable.
	recordScores: Map<number, number>;

	season: number;
};

// A team in one simulated season. These are reused for every sim and referenced directly by the grouped games, rather than looked up in maps by tid, because the regular season loop is the slowest part.
export type SimTeamState = {
	lost: number;

	// How much better or worse than its ovr the team is in this sim
	strengthOffset: number;

	won: number;
};

export type GroupedMatchup = {
	away: SimTeamState;
	awayOvr: number;
	home: SimTeamState;
	homeOvr: number;
	numGames: number;
};

export type SimTeamOddsParams = {
	// 0 if the playoffs already started
	numDaysUntilPlayoffs: number;

	// Defaults to as many as the work budget allows
	numSims?: number;
	playoffSeries?: Bracket;

	remainingGames: readonly RemainingGame[];

	season: number;
	teams: TeamOddsTeam[];
};

export type PlayoffsOddsSets = {
	// Teams that are sure to be in the playoffs, and teams that still might be
	clinchedTids: Set<number>;
	playoffsAliveTids: Set<number>;
};

// Everything that stays the same from one sim to the next
export type SimContext = {
	byConf: number | false;
	needDivisionRanks: boolean;
	numDaysUntilPlayoffs: number;
	numGamesPlayoffSeries: number[];
	numSims: number;
	playoffSeries: Bracket | undefined;
	random: () => number;
	recordScores: Map<number, number>;
	remainingMatchups: GroupedMatchup[];
	season: number;
	simStates: Map<number, SimTeamState>;
	teams: TeamOddsTeam[];
	usePts: boolean;
	getProb: ReturnType<typeof makeGetPregameWinProbability>;
	getPlayoffsStrength: (tid: number, day: number) => number;
};

export type SimCounts = {
	playoffsCounts: Map<number, number>;
	titleCounts: Map<number, number>;
	numTitlesCounted: number;
};
