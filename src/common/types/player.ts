import type { PlayerAward } from "./awards.ts";
import type { CollegeCareer } from "@fne/college";
import type {
	PlayerInjury,
	PlayerRatings,
	PlayerStats as PlayerStatsFootball,
} from "@fne/football";
import type { AiScoutingReport } from "@fne/football/scouting";
import type { NonEmptyArray } from "@fne/kernel";
import type { FaceConfig } from "facesjs";
import type { Contract, FlatContractInfo } from "./contract.ts";
import type { Flatten } from "./env.ts";
import type { Phase } from "./phase.ts";

export type MoodComponents = {
	marketSize: number;
	facilities: number;
	teamPerformance: number;
	hype: number;
	loyalty: number;
	trades: number;
	playingTime: number;
	rookieContract: number;
	difficulty: number;
	relatives: number;
	custom?: {
		text: string;
		amount: number;
	}[];
};

export type MoodTrait = "F" | "L" | "$" | "W";

export type PlayerFeatWithoutKey = {
	fid?: number;
	pid: number;
	name: string;
	pos: string;
	season: number;
	tid: number;
	oppTid: number;
	playoffs: boolean;
	gid: number;
	stats: Record<string, number>;
	result: "W" | "L" | "T";
	score: string;
	overtimes: number;
	numPeriods: number;
};

export type PlayerFeat = PlayerFeatWithoutKey & {
	fid: number;
};

type PlayerStatsCommon = {
	jerseyNumber?: string;
	playoffs: boolean;
	season: number;
	tid: number;
	yearsWithTeam: number;
};

// Input to processPlayerStats. Not just PlayerStats, it can also be a box score row, player feat, or sums of multiple rows (with extra properties like hasTot), and old rows can be missing stats or have ones that are no longer stored. So it is too varied to type precisely, and processPlayerStats reads it by stat name
export type PlayerStatsToProcess = object;

// Stats row as stored in the database, in p.stats. Like PlayerStatsPlus, this has the stats from all sports, because there is no good way to make it depend on the current sport. Numeric stats can be undefined in historical data from before a stat was tracked (even gp and min)
export type PlayerStats = Omit<
	Flatten<PlayerStatsFootball>,
	keyof PlayerStatsCommon
> &
	PlayerStatsCommon;

export type RelativeType = "brother" | "father" | "son";

export type Relative = {
	type: RelativeType;
	pid: number;
	name: string;
};

export type PlayerWithoutKey<Ratings = PlayerRatings> = {
	awards: PlayerAward[];
	born: {
		year: number;
		loc: string;
	};
	college: string;

	// Football only. History in the simulated college league, kept apart from stats and awards so no pro total counts it.
	collegeCareer?: CollegeCareer;

	// What the player is asking for. Defined for free agents, draft prospects, and players on a team who need a new contract (unsigned draft picks, or expiring contracts while re-signing).
	contractDemand?: FlatContractInfo & {
		temp?: true; // Used only during league creation, to mark demands that need to be normalized
	};

	// Every contract the player signed, oldest first. If he's on a team, his current contract is the last one, unless it ended early.
	contracts: Contract[];

	customMoodItems?: {
		amount: number;
		text: string;
		tid?: number;
	}[];
	diedYear?: number;
	draft: {
		round: number;
		pick: number;
		tid: number;
		originalTid: number;
		year: number;
		pot: number;
		ovr: number;
		skills: string[];
		dpid?: number;
	};
	face: FaceConfig;
	firstName: string;
	gamesUntilTradable: number;
	hgt: number;
	hof?: 1; // Would rather be boolean, but can't index boolean
	imgURL: string;
	injury: PlayerInjury;
	injuries: {
		season: number;
		games: number;
		type: string;
		ovrDrop?: number;
		potDrop?: number;
		severity?: "minor" | "moderate" | "significant";
	}[];
	jerseyNumber?: string; // Should be undefined only for a player who has never been on a team, or a player signed to his first team before the preseason
	lastName: string;

	// Optional because no upgrade. Scouting reports delivered to a team, oldest first.
	scoutingReports?: ScoutingReport[];

	// What AI teams' scouts learned about the player by team, oldest first. Kept apart from scoutingReports so no view of the user's can show them, and they have no text because nobody reads them.
	aiScoutingReports?: Record<number, AiScoutingReport[]>;
	moodTraits: MoodTrait[];
	numPlayersTradedAwayNormalized?: Record<number, number>;
	note?: string;
	noteBool?: 1; // Keep in sync with note - for indexing
	numDaysFreeAgent: number;

	// Teams that released this player and still owe him money, from endedEarly.tid of his contracts. This is only so the database can index players who are still owed, since IndexedDB can't index inside p.contracts. Missing if nobody owes him. Update with updateOwedByTids whenever endedEarly.tid changes.
	owedByTids?: number[];

	pid?: number;
	pos?: string; // Only in players from custom league files
	ptModifier: number;
	ratings: NonEmptyArray<Ratings>;
	real?: boolean;
	relatives: Relative[];
	retiredYear: number;
	rosterOrder: number;
	srID?: string;
	stats: PlayerStats[];
	statsTids: number[];
	tid: number;
	transactions?: (
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "draft";
				pickNum: number;
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "freeAgent";
				eid?: number;
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "trade";
				fromTid: number;
				eid?: number;
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "godMode";
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "import";
		  }
		| {
				season: number;
				phase: Phase;
				tid: number;
				type: "sisyphus";
				fromTid: number;
		  }
	)[]; // Only optional cause I'm worried about upgrades
	value: number;
	valueNoPot: number;
	watch?: number;
	weight: number;
	yearsFreeAgent: number;
};

export type Player<Ratings = PlayerRatings> = {
	pid: number;
} & PlayerWithoutKey<Ratings>;

// What a team believed about a player at one moment, for showing how a report changed the estimate. pot and potRange are missing while potential is unknown.
export type ScoutingEstimateSnapshot = {
	ovr: number;
	ovrRange: [number, number];
	pot?: number;
	potRange?: [number, number];
};

export type ScoutingReport = {
	tid: number;

	// When the team asked for the report
	season: number;
	phase: Phase;

	deliveredSeason: number;
	deliveredPhase: Phase;

	// Added to the team's precision about the player, in the same units as SCOUTING_CONSTANTS
	precision: number;

	text: string;
	before: ScoutingEstimateSnapshot;
	after: ScoutingEstimateSnapshot;
};

// Which week of which phase the AI teams last had, so a league that is loaded part way through goes on from there. A week is tagged by its season, phase and number, filed is the week whose reports were written, and failed the one that could not be, so neither is tried again.
export type AiScoutingClock = {
	season: number;
	phase: number;
	days: number;
	week?: number;
	filed?: string;
	failed?: string;
};

export type ScoutingRequest = {
	pid: number;
	tid: number;
	season: number;
	phase: Phase;

	// TeamScouting.week when asked, to know whether cancelling still refunds capacity
	week: number;
};

export type TeamScouting = {
	week: number;
	used: number;
	daysIntoWeek: number;
	pending: ScoutingRequest[];
	// Pids of the players still in college the team holds a report on
	collegeScouted?: number[];
};

export type Race = "asian" | "black" | "brown" | "white";

// Jersey number -> relative weight. Only numbers listed here can be generated, and a weight of 0 disables a number
export type JerseyNumberWeights = Record<string, number>;

export type JerseyNumbers = {
	// Used for positions without their own entry, and as a uniform fallback when all of a position's numbers are taken
	default: JerseyNumberWeights;

	positions?: Record<string, JerseyNumberWeights>;
};

export type PlayerBioInfo = {
	// This either overwrites a built-in country, or adds a new country
	countries?: Record<
		string,
		{
			// If any of these properties is undefined, fall back to default, then whatever the built-in value is (if it exists)
			first?: Record<string, number>;
			last?: Record<string, number>;
			colleges?: Record<string, number>;
			fractionSkipCollege?: number;
			races?: Record<Race, number>;
			flag?: string;
		}
	>;

	default?: {
		// Applies to all built-in countries, since there is just one global country list to override
		colleges?: Record<string, number>;

		// Applies to all built-in countries except US and Canada, where it's overridden to 0.02 by default
		fractionSkipCollege?: number;

		// Applies to no built-in countries, since they all have built-in defaults
		races?: Record<Race, number>;
	};

	// This specifies which countries (from the built-in database, and supplemented by "data" above)
	frequencies?: Record<string, number>;
};

export type PlayerBioInfoProcessed = {
	countries: Record<
		string,
		{
			first: [string, number][];
			last: [string, number][];
			colleges?: [string, number][];
			fractionSkipCollege?: number;
			races?: [Race, number][];
		}
	>;

	default: {
		colleges: [string, number][];
		fractionSkipCollege: number;
		races: [Race, number][];
	};

	// This specifies which countries (from the built-in database, and supplemented by "data" above)
	frequencies: [string, number][];
};
