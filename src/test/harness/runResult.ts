import type { ExecutiveTraits } from "../../common/executiveTypes.ts";
import type { EvidenceInput } from "../../common/executiveEvidenceTypes.ts";
import type { HarnessMetric } from "./metricKeys.ts";
import type { ScorecardData } from "./scorecardData.ts";
import type { StrategyFields } from "./strategyFields.ts";

export type GmRow = {
	eid: number;
	tid: number;
	archetype: string;
	traits: ExecutiveTraits;
};

// The fields the trade intent and GM turnover rows read. strategy is the one the team holds after the season's review, so it is in force from that offseason to the end of the next playoffs. gmEid is the GM who ran the team in that regular season, missing for a team without one.
export type GmTradesSeason = {
	strategy: "contending" | "rebuilding";
	gmEid?: number;
};

// The strategy fields are missing in result files written before the strategy gate existed
export type TeamSeasonRow = Partial<GmTradesSeason> & {
	season: number;
	tid: number;
	won: number;
	lost: number;
	tied: number;
	payroll: number;
	capRoom: number;
	// The part of payroll that is rookie contracts, which a hard cap lets a team sign above the cap
	rookiePayroll: number;
	// Players on the roster when the payroll is read, which is the start of the next preseason
	rosterSize: number;
	madePlayoffs: boolean;
	wonTitle: boolean;
} & Partial<StrategyFields>;

// What each AI team did in the draft, free agency and re-signing, read from the events and the contracts of the league, so it does not depend on the evidence module. Ages are the player's age in the season of the event. Years is the number of seasons the contract pays.
export type DraftRow = {
	season: number;
	tid: number;
	age: number;
	pos: string;
};

export type SigningRow = DraftRow & { amount: number; years: number };

export type Decisions = {
	drafts: DraftRow[];
	signings: SigningRow[];
	reSigns: SigningRow[];
};

// What one side of a trade gave up. owedAfter is the number of its own future firsts that other teams hold once the trade is done.
export type TradeSide = {
	firsts: number;
	vets: number;
	owedAfter: number;
};

// firsts is the number of first round picks that changed hands in the trade. phase and sent are missing in result files written before the trade intent rows existed, and sent follows the order of tids.
export type TradeRow = {
	season: number;
	tids: [number, number];
	firsts: number;
	phase?: number;
	sent?: [TradeSide, TradeSide];
};

export type GmExitRow = {
	eid: number;
	tid: number;
	season: number;
	reason: "fired" | "retired";
};

export type RunResult = {
	seed: number;
	mode: string;
	fingerprint: string;
	gms: GmRow[];
	teamSeasons: TeamSeasonRow[];
	trades: TradeRow[];
	decisions: Decisions;
	evidence: Record<string, Record<number, HarnessMetric[]>>;
	inputs: Record<number, EvidenceInput>;
	// Missing in result files written before the scorecard existed
	scorecard?: ScorecardData;
	// Missing in result files written before GMs could leave
	gmExits?: GmExitRow[];
};

export type CollectedTeamSeason = Partial<GmTradesSeason> & {
	season: number;
	tid: number;
	won: number;
	lost: number;
	tied: number;
	playoffRoundsWon: number;
	payroll: number;
	// The cap when the payroll is read, since the football cap grows every season
	salaryCap: number;
	rookiePayroll: number;
	rosterSize: number;
} & Partial<StrategyFields>;

export type CollectedTrade = {
	season: number;
	tids: [number, number];
	pickRounds: number[];
	phase?: number;
	sent?: [TradeSide, TradeSide];
};

export type Collected = Omit<RunResult, "teamSeasons" | "trades"> & {
	numPlayoffRounds: number;
	teamSeasons: CollectedTeamSeason[];
	trades: CollectedTrade[];
};

const FIRST_ROUND = 1;
const NO_PLAYOFFS = -1;

// playoffRoundsWon is -1 for a team that missed the playoffs and equals the number of series for the champion
export const toRunResult = ({
	numPlayoffRounds,
	teamSeasons,
	trades,
	...rest
}: Collected): RunResult => ({
	...rest,
	teamSeasons: teamSeasons.map(({ playoffRoundsWon, salaryCap, ...row }) => ({
		...row,
		capRoom: salaryCap - row.payroll,
		madePlayoffs: playoffRoundsWon > NO_PLAYOFFS,
		wonTitle: playoffRoundsWon === numPlayoffRounds,
	})),
	trades: trades.map(({ pickRounds, ...row }) => ({
		...row,
		firsts: pickRounds.filter((round) => round === FIRST_ROUND).length,
	})),
});

export type BalanceRun = Pick<
	RunResult,
	"seed" | "gms" | "teamSeasons" | "trades" | "decisions"
>;

export type NflReference = {
	winSpread: number;
	winPersistence: number;
};
