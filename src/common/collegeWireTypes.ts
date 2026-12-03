export type Program = { ctid: number; abbrev: string; name: string };

export type Ranked = Program & { rank?: number };

export type WireSide = Ranked & { pts: number; record?: string };

export type WireGame = { winner: WireSide; loser: WireSide };

type WirePlayer = { pid: number; name: string; pos: string };

export type WireAward = WirePlayer & { award: string; program: Program };

export type PostseasonStage = "conference" | "bowl" | "playoff" | "final";

// What happened, without words, since every headline is written in the interface's copy
type CollegeStoryBody =
	| ({ kind: "upset" | "showdown" } & WireGame)
	| ({ kind: "postseason"; stage: PostseasonStage; label: string } & WireGame)
	| { kind: "bowls"; games: WireGame[] }
	| { kind: "numberOne"; program: Program; previous: Program; record?: string }
	| { kind: "entered"; programs: Ranked[] }
	| { kind: "playerOfTheYear"; winner: WireAward }
	| { kind: "awards"; winners: WireAward[] }
	| { kind: "coach"; program: Program; coach: string; previous: string };

export type WirePhase = "offseason" | "season" | "postseason";

// Week 0 is the offseason before the first game, and a story's weight ranks it for the front page
export type RawStory = CollegeStoryBody & {
	key: string;
	season: number;
	week: number;
	weight: number;
};

export type CollegeStory = RawStory & { phase: WirePhase };

export type CollegeWire =
	| { enabled: false }
	| { enabled: true; season: number; stories: CollegeStory[] };
