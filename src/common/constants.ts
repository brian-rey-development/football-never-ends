import { PLAYOFFS_PHASE } from "@fne/football/scouting";
import type { Phase } from "./types/phase.ts";
import type { DraftType } from "./types/gameAttributes.ts";
import type { MoodTrait } from "./types/player.ts";
import type { Award } from "./types/awards.ts";
import type {
	PlayerStatAttr,
	PlayerStatsTables,
} from "./types/playerFormat.ts";

export const DIFFICULTY = {
	Easy: -0.25,
	Normal: 0,
	Hard: 0.25,
	Insane: 1,
};

// FNE's first schema kept the number of the database it grew from, because IndexedDB refuses to open a database at a lower version than the one stored, which would lock out every league already created
export const FIRST_LEAGUE_DATABASE_VERSION = 80;

export const LEAGUE_DATABASE_VERSION = 80;

export const NO_LOTTERY_DRAFT_TYPES = new Set<DraftType>([
	"freeAgents",
	"noLottery",
	"noLotteryReverse",
	"random",
]);

export const PHASE = {
	EXPANSION_DRAFT: -2,
	FANTASY_DRAFT: -1,
	PRESEASON: 0,
	REGULAR_SEASON: 1,
	AFTER_TRADE_DEADLINE: 2,
	PLAYOFFS: PLAYOFFS_PHASE,
	DRAFT_LOTTERY: 4,
	DRAFT: 5,
	AFTER_DRAFT: 6,
	RESIGN_PLAYERS: 7,
	FREE_AGENCY: 8,
} satisfies Record<string, Phase>;

export const REMAINING_PLAYOFF_TEAMS_PHASES = new Set<Phase>([
	PHASE.REGULAR_SEASON,
	PHASE.AFTER_TRADE_DEADLINE,
	PHASE.PLAYOFFS,
]);

export const PHASES_WHERE_TEAMS_CAN_BE_DISABLED = new Set<Phase>([
	PHASE.PRESEASON,
	PHASE.DRAFT_LOTTERY,
	PHASE.AFTER_DRAFT,
	PHASE.RESIGN_PLAYERS,
	PHASE.FREE_AGENCY,
]);

export const PLAYER = {
	FREE_AGENT: -1,
	UNDRAFTED: -2,
	RETIRED: -3,

	// Store current draft class here during fantasy draft
	UNDRAFTED_FANTASY_TEMP: -6,

	// A team that has no row in the season, as before it joined or after it was contracted
	DOES_NOT_EXIST: -7,

	// Used for summed up season stats for multiple teams
	TOT: -8,

	// A player in the simulated college league. Must stay below UNDRAFTED, so the cache never loads these rows.
	COLLEGE: -9,
} as const;

// College players take pids from here up, so creating them never moves the pid of a pro player
export const COLLEGE_PID_BASE = 2 ** 30;

export const PHASE_TEXT = {
	"-2": "expansion draft",
	"-1": "fantasy draft",
	"0": "preseason",
	"1": "regular season",
	"2": "regular season",
	"3": "playoffs",
	"4":
		// Would be better to read from g.get("draftType")
		"before draft",
	"5": "draft",
	"6": "after draft",
	"7": "re-sign players",
	"8": "free agency",
};

export const STRIPE_PUBLISHABLE_KEY =
	__NODE_ENV === "development"
		? "pk_test_Qbz0froGmHLp0dPCwHoYFY08"
		: "pk_live_Dmo7Vs6uSaoYHrFngr4lM0sa";

// Stats from PLAYER_STATS_TABLES, without "pos" which is only a column in the table and not an actual stat
export const getPlayerStatsTableStats = (
	stats: PlayerStatsTables[string]["stats"],
) => {
	return stats.filter((stat): stat is PlayerStatAttr => stat !== "pos");
};

export const TIME_BETWEEN_GAMES: string = "week";

export const MOOD_TRAITS: Record<MoodTrait, string> = {
	F: "Fame",
	L: "Loyalty",
	$: "Money",
	W: "Winning",
};

// Formulas that scale with the salary cap were tuned for these values, which were defaultGameAttributes.salaryCap at the time. They're frozen, because otherwise those formulas would need to be retuned whenever the default changes.
export const SALARY_CAP_SCALE = 200000;

// Some older formulas use the basketball value for every sport
export const SALARY_CAP_SCALE_LEGACY = 90000;

export const DEFAULT_STADIUM_CAPACITY = 70000;

export const COURT = "field";

export const GAME_ACRONYM = "FNE";

export const GAME_NAME = "Football Never Ends";

export const TIEBREAKERS = {
	commonOpponentsRecord: "Common opponents record",
	confRecordIfSame: "Conference record (same conf)",
	divRecordIfSame: "Division record (same div)",
	divWinner: "Division winner",
	headToHeadRecord: "Head-to-head record",
	marginOfVictory: "Margin of victory",
	strengthOfVictory: "Strength of victory",
	strengthOfSchedule: "Strength of schedule",
	coinFlip: "Coin flip",
};

// This is only applied by default in hockey, but it's still used in all sports if "pts" are explicitly requested and there is no formula set
export const DEFAULT_POINTS_FORMULA = "2*W+OTL+T";

export const DEFAULT_JERSEY = "football";

export const JERSEYS = {
	football: "Default",
	football2: "Shoulder flair",
	football5: "Shoulder flair 2",
	football3: "Shoulder stripes",
	football4: "Low flair",
};

// Target: 90% in playThroughInjuriesFactor
export const DEFAULT_PLAY_THROUGH_INJURIES: [number, number] = [0, 2];

export const DAILY_SCHEDULE = "Weekly Schedule";

export const DEFAULT_PHASE_CHANGE_REDIRECTS = [1, 3, 4, 5, 7, 8] as Phase[];

export const DEFAULT_GAME_PREDICTION = "probability";

export const EXHIBITION_GAME_SETTINGS = [
	"maxOvertimes",
	"shootoutRounds",
	"maxOvertimesPlayoffs",
	"shootoutRoundsPlayoffs",
	"quarterLength",
	"overtimeLength",
	"overtimeLengthPlayoffs",
	"numPeriods",
	"pace",
	"homeCourtAdvantage",
	"foulRateFactor",
	"injuryRate",
	"fantasyPoints",
	"passFactor",
	"rushYdsFactor",
	"passYdsFactor",
	"completionFactor",
	"scrambleFactor",
	"sackFactor",
	"fumbleFactor",
	"intFactor",
	"fgAccuracyFactor",
	"fourthDownFactor",
	"onsideFactor",
	"onsideRecoveryFactor",
	"gender",
	"neutralSite",
	"scrimmageTouchbackKickoff",
	"twoPointConversions",
	"footballOvertime",
	"footballOvertimePlayoffs",
] as const;

export const DEPTH_CHART_NAME = "Depth Chart";

export const DEFAULT_TEAM_COLORS: [string, string, string] = [
	"#000000",
	"#cccccc",
	"#ffffff",
];

export const SKILLS: Record<string, string> = {
	Pa: "Accurate passer",
	Pd: "Deep passer",
	Ps: "Smart passer",
	A: "Athletic",
	X: "Explosive runner",
	H: "Hands",
	Bp: "Pass blocker",
	Br: "Run blocker",
	PR: "Pass rusher",
	RS: "Run stopper",
	L: "Lockdown coverage",
};

// These positions can never be a player's main position
export const NOT_REAL_POSITIONS = new Set(["KR", "PR"]);

// ...but getPosByGpF can return DH, so that can show up as a player's position some places, including awards
export const NOT_REAL_POSITIONS_AWARDS = new Set(["KR", "PR"]);

export const COLA_ALPHA = 1000;
export const COLA_OPT_OUT_PENALTY = 2000;

// We need to identify errors with a consistent message rather than instanceof or a custom property if they cross between ui and worker
export const ERROR_MESSAGE_ONE_TAB =
	"Your browser only supports opening a league in one tab at a time. If this league is not open in another tab, please wait a few seconds and reload.";
export const ERROR_MESSAGE_UNDEFINED_SEASON =
	"Undefined season - an error may have occurred while creating this league";
export const ERROR_MESSAGE_LEAGUE_NOT_FOUND = "League not found.";

export const TEAM_AWARD_INFO:
	| {
			byPos: false;
			numPlayersPerTeam: number;
	  }
	| {
			byPos: true;
			positions: Partial<Record<Award["showStats"], string[]>> &
				Record<"default", string[]>;
	  } = {
	byPos: true,
	positions: {
		default: [
			"QB",
			"RB",
			"RB",
			"WR",
			"WR",
			"TE",
			"OL",
			"OL",
			"OL",
			"OL",
			"OL",
			"DL",
			"DL",
			"DL",
			"DL",
			"LB",
			"LB",
			"LB",
			"S",
			"S",
			"CB",
			"CB",
			"K",
			"P",
		],
	},
};
