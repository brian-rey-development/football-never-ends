import type { Rng } from "@fne/kernel";
import type { TeamNum } from "../../playByPlay.ts";
import type { ChaseCell, ClockSituation } from "../clockRules.ts";
import type { OvertimeState } from "../fourthDownRules.ts";
import type { LngTracker } from "../LngTracker.ts";
import type { DefenseOrder } from "../defensiveCall.ts";
import type { PassStateEffect } from "../passModel.ts";
import type {
	PenaltyPlayType,
	PlayerGameSim,
	PlayersOnField,
	TeamGameSim,
} from "../types.ts";
import type { Play } from "./Play.ts";
import type { PlayByPlayLogger } from "./PlayByPlayLogger.ts";
import type { GameSimSettings } from "./settings.ts";
import type { PlayValuer, ValuedPlay } from "./valuation.ts";
import type { ClockState, FieldState, PlayComposites } from "./PlayState.ts";

export type LineupPlayType =
	| "starters"
	| "run"
	| "pass"
	| "extraPoint"
	| "fieldGoal"
	| "punt"
	| "kickoff";

type PenaltyContext = {
	ballCarrier?: PlayerGameSim;
	incompletePass?: boolean;
	playYds?: number;
};

type TimeoutCall = { offense: boolean; toStopClock: boolean };

// Where the ball is and whose it is, between plays
export type { ClockState, FieldState };

// The probabilities, penalties, timeouts and runoff a play draws on, bound to one game. GameSim builds them from the engine's modules, and options.rules or an assignment to game.rules replaces an entry, which is how a test pins one outcome
export type GameRules = {
	probFumble(p: PlayerGameSim): number;
	probSack(qb: PlayerGameSim): number;
	probInt(
		qb: PlayerGameSim,
		defender: PlayerGameSim,
		airYds: number,
		state?: PassStateEffect,
	): number;
	probComplete(
		qb: PlayerGameSim,
		target: PlayerGameSim,
		defender: PlayerGameSim,
		airYds: number,
		state?: PassStateEffect,
	): number;
	probScramble(qb?: PlayerGameSim): number;
	probMadeFieldGoal(
		kicker?: PlayerGameSim,
		scrimmage?: number,
		accuracyFactor?: number,
	): number;
	probForgetToGoDown(): number;
	getTalentPassOdds(): number;
	checkPenalties(playType: PenaltyPlayType, context?: PenaltyContext): boolean;
	doTimeout(t: TeamNum, call: TimeoutCall): void;
	drawRunoff(
		playType: string,
		hurry: boolean,
		keeper: boolean,
		chase?: ChaseCell,
	): number;
	recordValuedPlay(play: ValuedPlay | undefined): void;
};

// A module's host names the rules it calls, so a test builds only those
export type RulesHost<K extends keyof GameRules> = {
	readonly rules: Pick<GameRules, K>;
};

// The game a module of the engine works on. Each module takes the members it needs as a Pick of this, and the methods here are the seams the game keeps on its instance, so a module reaches them through the game and a test can replace one
export interface GameSimHost {
	readonly id: number;
	readonly allStarGame: boolean;
	readonly neutralSite: boolean;
	readonly baseInjuryRate: number;
	readonly settings: GameSimSettings;
	readonly rng: Rng;
	readonly team: [TeamGameSim, TeamGameSim];
	readonly playersOnField: [PlayersOnField, PlayersOnField];
	readonly compositeScale: [number, number];
	composites: PlayComposites;
	readonly lngTracker: LngTracker;
	readonly playByPlay: PlayByPlayLogger;
	readonly valuer: PlayValuer;
	currentPlay: Play;
	readonly field: FieldState;
	readonly clockState: ClockState;
	awaitingKickoff: TeamNum | undefined;
	awaitingAfterSafety: boolean;
	awaitingAfterTouchdown: boolean;
	twoPointConversionTeam: TeamNum | undefined;
	overtimeState: OvertimeState;
	order: { defense?: DefenseOrder } | undefined;
	clockSituation(): ClockSituation;
	updatePlayersOnField(playType: LineupPlayType): void;
	recordStat(
		t: TeamNum,
		p: PlayerGameSim | undefined,
		s: string,
		amt?: number,
		remove?: boolean,
	): void;
	readonly rules: GameRules;
	doPass(): number;
	doRun(qbScramble?: boolean): number;
}
