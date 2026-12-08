// What a coach can call from the play sheet of a live field game
export type PlayFamily = "inside" | "outside" | "quick" | "mid" | "deep";

export type CoverageCall = "man" | "cover3" | "cover2" | "quarters" | "blitz";

type SheetPlayType =
	| "run"
	| "pass"
	| "punt"
	| "fieldGoal"
	| "extraPoint"
	| "twoPointConversion";

export type SheetCall =
	| { kind: "coordinator" }
	| { kind: "play"; playType: SheetPlayType; family?: PlayFamily }
	| { kind: "defense"; coverage: CoverageCall };

// The moment the game waits at. The defense is not told what is coming, so it has no options
export type SheetPoint = {
	side: "offense" | "defense";
	o: 0 | 1;
	down: number;
	toGo: number;
	scrimmage: number;
	try: boolean;
	options: readonly string[];
	suggested: string | undefined;
};
