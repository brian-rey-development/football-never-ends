// What a coach can call from the play sheet of a live field game
type SheetPlayType =
	| "run"
	| "pass"
	| "punt"
	| "fieldGoal"
	| "extraPoint"
	| "twoPointConversion";

export type SheetCall =
	| { kind: "coordinator" }
	| { kind: "play"; playType: SheetPlayType; play?: string }
	| { kind: "defense"; coverage: string };

// Where a mark of a play diagram sits, in yards forward of the ball and across the field
export type ArtPoint = [forward: number, across: number];

export type ArtLine = {
	role: "route" | "back" | "run" | "fake" | "rush" | "man";
	points: ArtPoint[];
};

export type PlayArt = {
	// The side being called, and the side it is drawn against
	own: ArtPoint[];
	other: ArtPoint[];
	blockers: ArtPoint[];
	lines: ArtLine[];
	zones: { at: ArtPoint; deep: boolean }[];
};

export type CardGroup =
	| "run"
	| "quick"
	| "mid"
	| "deep"
	| "zone"
	| "man"
	| "blitz";

export type PlayCard = {
	id: string;
	name: string;
	group: CardGroup;
	playType?: "run" | "pass";
	formation?: string;
	playAction?: boolean;
	rushers?: number;
	art: PlayArt;
};

// The moment the game waits at. The defense is not told what is coming, so it has no options
export type SheetPoint = {
	session: number;
	side: "offense" | "defense";
	o: 0 | 1;
	down: number;
	toGo: number;
	scrimmage: number;
	try: boolean;
	options: readonly string[];
	suggested: string | undefined;
	cards: readonly PlayCard[];
};
