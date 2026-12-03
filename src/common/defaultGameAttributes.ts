import { DEFAULT_CONFS, DEFAULT_DIVS } from "./nflDefaults.ts";
import { DEFAULT_STADIUM_CAPACITY } from "./constants.ts";
import { DEFAULT_NUM_PERIODS, DEFAULT_QUARTER_LENGTH } from "@fne/football";
import { registerGlobal } from "./registerGlobal.ts";
import type {
	AwardSettingIndividual,
	AwardSettingTeam,
} from "./types/awards.ts";
import type {
	GameAttributeKey,
	GameAttributesLeagueWithHistory,
	GameAttributeWithHistory,
} from "./types/gameAttributes.ts";
import type { GameAttributesLeague } from "./types/gameAttributes.ts";

export const wrapFromStart = <T>(value: T): GameAttributeWithHistory<T> => [
	{
		start: -Infinity,
		value,
	},
];

// gameAttributes is mixed up between league settings, game state, teams, and cache
export const gameAttributesKeysGameState: GameAttributeKey[] = [
	"phase",
	"nextPhase",
	"gameOver",
	"godMode",
	"godModeInPast",
	"otherTeamsWantToHire",
	"lowestDifficulty",
	"difficulty",
	"gracePeriodEnd",
	"lid",
	"userTid",
	"userTids",
	"season",
	"startingSeason",
	"numDraftPicksCurrent",
	"expansionDraft",
	"autoRelocate",
	"autoExpand",
	"tradeProposalsSeed",
	"scoutingSeed",
	"aiScoutingClock",
	"executiveQuoteUsage",
];
export const gameAttributesKeysTeams: GameAttributeKey[] = ["confs", "divs"];
export const gameAttributesCache: GameAttributeKey[] = [
	"numTeams",
	"numActiveTeams",
	"teamInfoCache",
];

// Defined up here mostly for achievements, which need the default awards
export const defaultAwards: {
	all: AwardSettingTeam;
	alr: AwardSettingTeam;
	fmvp: AwardSettingIndividual;
	mvp: AwardSettingIndividual;
} = {
	all: {
		shortName: "ALL",
		name: "All-League",
		formula:
			"4*defSk+0.4*defTckLoss+0.2*defTckAst+0.4*defTckSolo+3*defFmbFrc+3*defFmbRec+6*defInt+2*defPssDef",
		formulaByPos: {
			QB: "0.5*(0.125*rusYds+6*rusTD-2*fmbLost) + 1.1*(0.04*pssYds+4*pssTD-2.5*pssInt)",
			RB: "0.125*rusYds+6*rusTD-2*fmbLost + 0.5*(0.0975*recYds+6*recTD)",
			WR: "0.0975*recYds+6*recTD",
			TE: "0.0975*recYds+6*recTD",
			OL: "(pbw+rbw)/(0.1+pba+rba)*(pba+rba)^(1/2)",
			K: "fg",
			P: "pntYds",
		},
		showStats: "overall",
		numTeams: 2,
	},
	alr: {
		shortName: "ALR",
		name: "All-Rookie",
		formula:
			"4*defSk+0.4*defTckLoss+0.2*defTckAst+0.4*defTckSolo+3*defFmbFrc+3*defFmbRec+6*defInt+2*defPssDef",
		formulaByPos: {
			QB: "0.5*(0.125*rusYds+6*rusTD-2*fmbLost) + 1.1*(0.04*pssYds+4*pssTD-2.5*pssInt)",
			RB: "0.125*rusYds+6*rusTD-2*fmbLost + 0.5*(0.0975*recYds+6*recTD)",
			WR: "0.0975*recYds+6*recTD",
			TE: "0.0975*recYds+6*recTD",
			OL: "(pbw+rbw)/(0.1+pba+rba)*(pba+rba)^(1/2)",
		},
		showStats: "overall",
		rookie: true,
		numTeams: 1,
	},
	fmvp: {
		shortName: "FMVP",
		name: "Finals MVP",
		formula:
			"(pssYds/25 + 4*pssTD + (recYds+rusYds)/10 + 6*(recTD+rusTD+prTD+krTD+defIntTD+defFmbTD) + 1.75*(1.75*defSk + (defTckSolo + defTckAst)/10 + 2*defInt + defPssDef + 2*defFmbFrc + 2*defFmbRec + 5*defSft)) * (1+0.5*won)",
		showStats: "overall",
		statRange: -1,
	},
	mvp: {
		shortName: "MVP",
		name: "Most Valuable Player",
		formula:
			"0.125*rusYds+6*rusTD-2*fmbLost + 0.0975*recYds+6*recTD + 1.1*(0.04*pssYds+4*pssTD-2.5*pssInt) + 2.25*(4*defSk+0.4*defTckLoss+0.2*defTckAst+0.4*defTckSolo+3*defFmbFrc+3*defFmbRec+6*defInt+2*defPssDef) + 6*(prTD+krTD) + 4*(pbw+rbw)/(0.1+pba+rba)*(pba+rba)^(1/2)",
		formulaByPos: {
			QB: "0.5*(0.125*rusYds+6*rusTD-2*fmbLost) + 0.0975*recYds+6*recTD + 1.1*(0.04*pssYds+4*pssTD-2.5*pssInt) + 2.25*(4*defSk+0.4*defTckLoss+0.2*defTckAst+0.4*defTckSolo+3*defFmbFrc+3*defFmbRec+6*defInt+2*defPssDef) + 6*(prTD+krTD) + 4*(pbw+rbw)/(0.1+pba+rba)*(pba+rba)^(1/2)",
		},
		showStats: "overall",
		actAs: "mvp",
	},
};

export const defaultAwardsFootball = {
	dpoy: {
		shortName: "DPOY",
		name: "Defensive Player of the Year",
		formula:
			"4*defSk+0.4*defTckLoss+0.2*defTckAst+0.4*defTckSolo+3*defFmbFrc+3*defFmbRec+6*defInt+2*defPssDef",
		showStats: "defense",
	} as AwardSettingIndividual,
	droy: {
		shortName: "DROY",
		name: "Defensive Rookie of the Year",
		formula:
			"4*defSk+0.4*defTckLoss+0.2*defTckAst+0.4*defTckSolo+3*defFmbFrc+3*defFmbRec+6*defInt+2*defPssDef",
		showStats: "defense",
		rookie: true,
		actAs: "roy",
	} as AwardSettingIndividual,
	opoy: {
		shortName: "OPOY",
		name: "Offensive Player of the Year",
		formula: "0.125*rusYds+6*rusTD-2*fmbLost + 0.0975*recYds+6*recTD",
		showStats: "overall",
		opoyFormula:
			"0.125*rusYds+6*rusTD-2*fmbLost + 0.0975*recYds+6*recTD + 1.1*(0.04*pssYds+4*pssTD-2.5*pssInt)",
	} as AwardSettingIndividual,
	oroy: {
		shortName: "OROY",
		name: "Offensive Rookie of the Year",
		formula:
			"0.125*rusYds+6*rusTD-2*fmbLost + 0.0975*recYds+6*recTD + 1.1*(0.04*pssYds+4*pssTD-2.5*pssInt)",
		formulaByPos: {
			QB: "0.5*(0.125*rusYds+6*rusTD-2*fmbLost) + 0.0975*recYds+6*recTD + 1.1*(0.04*pssYds+4*pssTD-2.5*pssInt)",
		},
		showStats: "overall",
		rookie: true,
		actAs: "roy",
	} as AwardSettingIndividual,
	poy: {
		shortName: "POY",
		name: "Protector of the Year",
		formula: "(pbw+rbw)/(0.1+pba+rba)*(pba+rba)^(1/2)",
		showStats: "blocking",
	} as AwardSettingIndividual,
};

export const defaultGameAttributes: GameAttributesLeagueWithHistory = {
	phase: 0,
	nextPhase: undefined, // Used only for fantasy draft
	playerBioInfo: undefined,
	jerseyNumbers: undefined,
	injuries: undefined,
	tragicDeaths: undefined,
	daysLeft: 0, // Used only for free agency
	gameOver: false,
	godMode: false,
	godModeInPast: false,
	salaryCap: 150000, // [thousands of dollars]
	minPayroll: 95000, // [thousands of dollars]
	luxuryPayroll: 168000, // [thousands of dollars]
	luxuryTax: 1.5,
	minContract: 1200, // [thousands of dollars]
	maxContract: 50000, // [thousands of dollars]
	minContractLength: 1,
	maxContractLength: 5,
	minRosterSize: 10,
	maxRosterSize: 15,
	softCapTradeSalaryMatch: 125,
	numGames: wrapFromStart(82), // per season
	numGamesDiv: 16,
	numGamesConf: 36,
	otherTeamsWantToHire: false,
	gmFirstName: "",
	gmLastName: "",
	gmFaceSeed: 0,
	gmGender: "male",
	numPeriods: DEFAULT_NUM_PERIODS, // per game
	quarterLength: 12, // [minutes]
	overtimeLength: 5,
	overtimeLengthPlayoffs: null,
	confs: wrapFromStart(DEFAULT_CONFS),
	divs: wrapFromStart(DEFAULT_DIVS),
	numGamesPlayoffSeries: wrapFromStart([7, 7, 7, 7]),
	numPlayoffByes: wrapFromStart(0),
	aiTradesFactor: 1,
	stopOnInjury: false,
	stopOnInjuryGames: 20,
	// According to data/injuries.ods, 0.25 injuries occur every game. Divided over 10 players and ~200 possessions, that means each player on the court has P = 0.25 / 10 / 200 = 0.000125 probability of being injured this play.
	injuryRate: 0.25 / 10 / 200,
	homeCourtAdvantage: 1,
	// The tragic death rate is the probability that a player will die a tragic death on a given regular season day. Yes, this only happens in the regular season. With roughly 100 days in a season, the default is about one death every 50 years.
	tragicDeathRate: 1 / (100 * 50),
	// The probability that a new player will be the son or brother of an existing player. In practice, the observed number may be smaller than this because sometimes a valid match will not be found.
	sonRate: 0.02,
	brotherRate: 0.02,
	forceRetireAge: 0,
	forceRetireSeasons: 0,
	minRetireAge: 26,
	groupScheduleSeries: false,

	salaryCapType: "soft",

	maxOvertimes: wrapFromStart(null),
	shootoutRounds: wrapFromStart(0),
	maxOvertimesPlayoffs: null,
	shootoutRoundsPlayoffs: 0,

	otl: wrapFromStart(false),

	draftType: "noLottery",
	draftLotteryCustomChances: [
		140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5,
	],
	draftLotteryCustomNumPicks: 4,
	numDraftRounds: 2,
	draftAges: [19, 22],
	defaultStadiumCapacity: DEFAULT_STADIUM_CAPACITY,
	playersRefuseToNegotiate: true,
	allStarGame: 0.7,
	allStarNum: 12,
	allStarType: "byConf",
	budget: true,
	numSeasonsFutureDraftPicks: 4,
	foulRateFactor: 1,
	rookieContractLengths: [3, 2],
	rookiesCanRefuse: true,

	pace: 100,
	expansionDraft: { phase: "setup" },

	challengeNoDraftPicks: false,
	challengeNoFreeAgents: false,
	challengeNoRatings: false,
	challengeNoTrades: false,
	challengeLoseBestPlayer: false,
	challengeFiredLuxuryTax: false,
	challengeFiredMissPlayoffs: false,
	challengeSisyphusMode: false,
	challengeThanosMode: 0,
	thanosCooldownEnd: undefined,
	repeatSeason: undefined,
	equalizeRegions: false,
	spectator: false,
	playerMoodTraits: true,
	aiJerseyRetirement: true,
	tiebreakers: wrapFromStart([
		"headToHeadRecord",
		"divWinner",
		"divRecordIfSame",
		"confRecordIfSame",
		"marginOfVictory",
		"coinFlip",
	]),
	hofFactor: 1,
	tradeDeadline: 0.6,
	pointsFormula: wrapFromStart(""),
	hideDisabledTeams: false,
	goatFormula: undefined,
	goatSeasonFormula: undefined,
	inflationAvg: 0,
	inflationMax: 0,
	inflationMin: 0,
	inflationStd: 0,
	riggedLottery: undefined,
	numDraftPicksCurrent: undefined,
	playoffsByConf: true,
	playoffsNumTeamsDiv: wrapFromStart(0),
	playoffsReseed: false,
	playIn: true,
	draftPickAutoContract: true,
	draftPickAutoContractPercent: 25,
	draftPickAutoContractRounds: 1,
	gender: "male",
	heightFactor: 1,
	weightFactor: 1,
	numWatchColors: 1,
	autoExpand: undefined,
	autoExpandProb: 0,
	autoExpandNumTeams: 2,
	autoExpandMaxNumTeams: 40,
	autoExpandGeo: "naFirst",
	autoRelocate: undefined,
	autoRelocateProb: 0,
	autoRelocateGeo: "naFirst",
	autoRelocateRebrand: true,
	autoRelocateRealign: true,
	alwaysShowCountry: false,

	// These will always be overwritten when creating a league, just here for TypeScript
	lid: 0,
	userTid: wrapFromStart(0),
	userTids: [0],
	season: 0,
	startingSeason: 0,
	teamInfoCache: [],
	gracePeriodEnd: 0,
	numTeams: 0,
	numActiveTeams: 0,
	difficulty: 0, // See constants.DIFFICULTY for values
	lowestDifficulty: 0,
	fantasyPoints: undefined,

	passFactor: 1,
	rushYdsFactor: 1,
	passYdsFactor: 1,
	completionFactor: 1,
	scrambleFactor: 1,
	sackFactor: 1,
	fumbleFactor: 1,
	intFactor: 1,
	fgAccuracyFactor: 1,
	fourthDownFactor: 1,
	onsideFactor: 1,
	onsideRecoveryFactor: 1,
	scrimmageTouchbackKickoff: 35,
	twoPointConversions: true,
	footballOvertime: "bothPossess",
	footballOvertimePlayoffs: "bothPossess",

	neutralSite: "never",
	tradeProposalsSeed: 0,
	scoutingSeed: 0,
	aiScoutingClock: { season: -1, phase: -1, days: 0 },
	executiveQuoteUsage: { version: 1, quotes: 0, league: {}, order: {}, gm: {} },
	collegeLeague: true,
	saveOldBoxScores: {
		pastSeasons: 2,
		pastSeasonsType: "all",
		note: "all",
	},
	currencyFormat: ["$", ".", ""],
	forceHistoricalRosters: false,
	fakeAgeProb: 0.01,
	awards: [
		defaultAwards.mvp,
		defaultAwardsFootball.opoy,
		defaultAwardsFootball.poy,
		defaultAwardsFootball.dpoy,
		defaultAwardsFootball.oroy,
		defaultAwardsFootball.droy,
		defaultAwards.fmvp,
		defaultAwards.all,
		defaultAwards.alr,
	],
};

export const footballOverrides: Partial<GameAttributesLeagueWithHistory> = {
	numGames: wrapFromStart(17),
	numGamesDiv: 6,
	numGamesConf: 6,
	quarterLength: DEFAULT_QUARTER_LENGTH,
	overtimeLength: 10,
	overtimeLengthPlayoffs: 15,
	numGamesPlayoffSeries: wrapFromStart([1, 1, 1, 1]),
	numPlayoffByes: wrapFromStart(2),
	stopOnInjuryGames: 1,
	salaryCapType: "hard",
	maxOvertimes: wrapFromStart(1),
	draftType: "noLottery",
	numDraftRounds: 7,
	draftAges: [21, 22],
	salaryCap: 301200, // NFL 2026 cap, $301.2M per club
	minPayroll: 271080, // 90% of the cap, the CBA minimum team cash spending for 2024-2026
	luxuryPayroll: 376500, // Inert under a hard cap, kept at 125% of the cap as before
	minContract: 885, // NFL 2026 minimum for a player with 0 credited seasons
	// About 20% of the cap, near the top 2026 average annual value ($63.1M, Mahomes). Salaries scale with it, so payrolls start near 94% of the cap, as in the real league, against 76% at 15%
	maxContract: 60000,
	// The real cap grew from $133M in 2014 to $301.2M in 2026, about 7% a year, with one COVID drop in 2021 left out
	inflationAvg: 7.5,
	inflationStd: 3,
	inflationMin: 0,
	inflationMax: 14,
	minRosterSize: 40,
	maxRosterSize: 53, // NFL regular season active roster. The game has no injured reserve or practice squad, so injured players keep their spot
	// Arbitrary - 2 injuries per game. Divide over 1000 plays
	injuryRate: 2 / 1000,
	// The tragic death rate is the probability that a player will die a tragic death on a given regular season day. Yes, this only happens in the regular season. With roughly 20 days in a season, the default is about one death every 50 years.
	tragicDeathRate: 1 / (20 * 50),
	sonRate: 0.005,
	brotherRate: 0.005,
	allStarGame: -1,
	allStarNum: 44,
	allStarType: "byConf",
	tiebreakers: wrapFromStart([
		"headToHeadRecord",
		"divRecordIfSame",
		"commonOpponentsRecord",
		"confRecordIfSame",
		"strengthOfVictory",
		"strengthOfSchedule",
		"marginOfVictory",
		"coinFlip",
	]),
	tradeDeadline: 0.5,
	playoffsReseed: true,
	playoffsNumTeamsDiv: wrapFromStart(1),
	playIn: false,
	fantasyPoints: "standard",
	draftPickAutoContract: false,
	pace: 1,
	hofFactor: 1.2,
	neutralSite: "finals",
	awards: [
		defaultAwards.mvp,
		defaultAwardsFootball.opoy,
		defaultAwardsFootball.poy,
		defaultAwardsFootball.dpoy,
		defaultAwardsFootball.oroy,
		defaultAwardsFootball.droy,
		defaultAwards.fmvp,
		defaultAwards.all,
		defaultAwards.alr,
	],
};

Object.assign(defaultGameAttributes, footballOverrides);

registerGlobal({ defaultGameAttributes });

export const ALWAYS_WRAP = [
	"confs",
	"divs",
	"maxOvertimes",
	"numGames",
	"numGamesPlayoffSeries",
	"numPlayoffByes",
	"otl",
	"playoffsNumTeamsDiv",
	"pointsFormula",
	"shootoutRounds",
	"tiebreakers",
	"userTid",
] as const satisfies (keyof GameAttributesLeague)[];
