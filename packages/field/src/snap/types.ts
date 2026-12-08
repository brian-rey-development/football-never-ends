import type {
	DCallId,
	FieldPlayer,
	PlaybookId,
	ReplayFrame,
} from "../types.ts";

export type SnapSetup = {
	// QB RB X Z S/FB TE LT LG C RG RT
	offense: readonly FieldPlayer[];
	// Four rushers, three at the second level, two corners, two safeties
	defense: readonly FieldPlayer[];
	play: PlaybookId;
	coverage: DCallId;
	mirror: 1 | -1;
	yardLine: number; // yards from the offense's own goal line
	toGo: number;
	down: number;
	seed: number;
	box?: "heavy" | "base" | "light";
	// Late in a game the carrier goes down at this gain instead of running on
	goDownAt?: number;
};

export type SnapKind =
	| "run"
	| "scramble"
	| "complete"
	| "incomplete"
	| "throwaway"
	| "interception"
	| "sack";

export type SnapEnd =
	| "tackled"
	| "outOfBounds"
	| "touchdown"
	| "safety"
	| "touchback"
	| "incomplete";

export type SnapBlock = { id: number; won: boolean };

export type SnapOutcome = {
	kind: SnapKind;
	end: SnapEnd;
	yards: number; // from scrimmage, for an interception up to the catch
	carrier: number | undefined;
	passer: number | undefined;
	target: number | undefined;
	defender: number | undefined;
	tacklers: number[];
	airYards: number | undefined;
	// Yards to the offense's right of the ball, at the catch point or at the line
	lateral: number;
	returnYards: number | undefined;
	defended: boolean;
	timeToThrow: number | undefined;
	blocks: SnapBlock[];
	frames: ReplayFrame[];
	// Shown after the whistle, with no part in the result
	aftermath: ReplayFrame[];
};
