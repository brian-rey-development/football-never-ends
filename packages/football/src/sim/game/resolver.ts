import type { PassLocation, RunLane, TeamNum } from "../../playByPlay.ts";
import type { DefensiveCall } from "../defensiveCall.ts";
import type { PlayerGameSim, PlayersOnField } from "../types.ts";

// What a coach asked of one snap, in ids only the resolver knows how to read
export type SnapCall = { play?: string; coverage?: string };

export type SnapInput = {
	playType: "pass" | "run";
	o: TeamNum;
	offense: PlayersOnField;
	defense: PlayersOnField;
	defensiveCall: DefensiveCall;
	field: { scrimmage: number; down: number; toGo: number };
	goDownAt: number | undefined;
	called?: SnapCall;
};

type Blocks = Map<PlayerGameSim, { won: boolean }>;
type Ending = { tacklers: PlayerGameSim[]; outOfBounds: boolean };
type Throw = {
	qb: PlayerGameSim;
	target: PlayerGameSim;
	defender: PlayerGameSim;
	airYds: number;
	loc: PassLocation;
};

export type RunResult = Ending & {
	kind: "run";
	carrier: PlayerGameSim;
	yds: number;
	lane: RunLane;
	scramble: boolean;
};

export type CompleteResult = Ending & Throw & { kind: "complete"; yds: number };

export type InterceptionResult = Ending &
	Throw & { kind: "interception"; returnYds: number };

export type IncompleteResult = Throw & {
	kind: "incomplete";
	defended: boolean;
};

export type ThrowawayResult = {
	kind: "throwaway";
	qb: PlayerGameSim;
	loc: PassLocation;
};

export type SackResult = {
	kind: "sack";
	qb: PlayerGameSim;
	sacker: PlayerGameSim;
	beaten: PlayerGameSim | undefined;
	yds: number;
};

export type SnapResult = { blocks: Blocks } & (
	| RunResult
	| CompleteResult
	| InterceptionResult
	| IncompleteResult
	| ThrowawayResult
	| SackResult
);

// Decides what happens on a scrimmage snap. GameSim still rules the clock, the penalties, the fumbles and the score
export type PlayResolver = (input: SnapInput) => SnapResult;
