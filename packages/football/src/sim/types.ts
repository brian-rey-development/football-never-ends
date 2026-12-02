import type { playerStats } from "../stats/playerStats.ts";
import type { teamStats } from "../stats/teamStats.ts";
import type { Position, PlayerInjury } from "../types.ts";

export type CompositeRating =
	| "passingAccuracy"
	| "passingDeep"
	| "passingVision"
	| "athleticism"
	| "rushing"
	| "catching"
	| "gettingOpen"
	| "passBlocking"
	| "runBlocking"
	| "passRushing"
	| "runStopping"
	| "passCoverage"
	| "tackling"
	| "avoidingSacks"
	| "ballSecurity"
	| "endurance"
	| "speed"
	| "kickingPower"
	| "kickingAccuracy"
	| "puntingPower"
	| "puntingAccuracy";

// The team-level composites the lineup computes for the players on the field, which the pass and run models compare across the line
export type TeamCompositeRating =
	| "receiving"
	| "rushing"
	| "passRushing"
	| "runStopping"
	| "passCoverage"
	| "tackling"
	| "passBlocking"
	| "runBlocking";

type PlayerRawStat = (typeof playerStats.raw)[number];
type TeamRawStat = (typeof teamStats.raw)[number];

// Every raw stat starts at zero, and recordStat also writes keys it builds at run time
type PlayerStatLine = Record<PlayerRawStat, number> & Record<string, number>;

// Object.assign(stats, { ptsQtrs }) builds one, since an object literal cannot hold an array beside the numeric index. The shootout keys only exist once a shootout starts
export type TeamStatLine = Record<TeamRawStat, number> &
	Record<string, number> & { ptsQtrs: number[]; sPts?: number; sAtt?: number };

// Totals from before this game, which the play-by-play adds to the game's own for season marks
export type SeasonStatKey =
	| "pssTD"
	| "rusTD"
	| "recTD"
	| "defSk"
	| "fmb"
	| "defInt"
	| "pssInt"
	| "krTD"
	| "prTD"
	| "defFmbFrc";

export type PenaltyPlayType =
	| "beforeSnap"
	| "kickoffReturn"
	| "fieldGoal"
	| "punt"
	| "puntReturn"
	| "pass"
	| "run";

export type PlayerGameSim = {
	id: number;
	name: string;
	age: number;
	pos: string;
	valueNoPot: number;
	stat: PlayerStatLine;
	compositeRating: Record<CompositeRating, number>;
	skills: string[];
	injured: boolean;
	newInjury: boolean;
	injury: PlayerInjury & {
		playingThrough: boolean;
	};
	ptModifier: number;
	ovrs: Record<Position, number>;
	seasonStats: Record<SeasonStatKey, number>;
	energy: number;
	injuryRate: number;
};
export type PlayersOnField = Partial<Record<Position, PlayerGameSim[]>>;

export type TeamGameSim = {
	id: number;
	// Injury-adjusted, from loadTeams; the pre-game spread is built from it
	ovr?: number;
	pace: number; // mean number of possessions the team likes to have in a game
	stat: TeamStatLine;
	player: PlayerGameSim[];
	compositeRating: Record<TeamCompositeRating, number>;
	depth: Record<Position, PlayerGameSim[]>;
	// A college program's offensive family or a pro head coach's scheme leans the play calls, in log-odds of a pass, and sets how readily the team goes for it on fourth down in place of its drawn tendency. Pro teams without a coach drawn from traits have none.
	scheme?: { passLean: number; fourthDown: number };
	// Training camp intensity, a multiplier on every player's injury rate. Missing means 1.
	injuryFactor?: number;
};

export type Formation = {
	off: Partial<Record<Position, number>>;
	def: Partial<Record<Position, number>>;
};
