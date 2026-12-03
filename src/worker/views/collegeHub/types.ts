import type { CollegeStanding } from "@fne/college";
import type { DraftPreview } from "../collegeDraftClass.ts";
import type { Program, Ranked } from "../../../common/collegeWireTypes.ts";

export const COLLEGE_TABS = [
	"overview",
	"scores",
	"standings",
	"rankings",
	"postseason",
] as const;

export type CollegeTab = (typeof COLLEGE_TABS)[number];
type Scored = Ranked & { pts: number };
export type Tally = { won: number; lost: number };

export type StatPart = { value: number; unit: string; digits?: number };

export type Top25Row = {
	rank: number;
	ctid: number;
	name: string;
	abbrev: string;
	conference: string;
	won: number;
	lost: number;
};

export type HeadlineSide = Scored & {
	won: number;
	lost: number;
	seed?: number;
};

export type Headline = {
	championship: boolean;
	week: number;
	label?: string;
	away: HeadlineSide;
	home: HeadlineSide;
};

export type AwardRow = {
	type: string;
	name: string;
	pos: string;
	program: Program;
	line: StatPart[];
};

export type LeaderColumn = { label: string; tip?: string; digits?: number };

export type LeaderPlayer = {
	pid: number;
	name: string;
	classLabel?: string;
	program: Program;
	values: number[];
};

export type LeaderBoard = {
	key: "passing" | "rushing" | "receiving";
	title: string;
	columns: LeaderColumn[];
	rows: LeaderPlayer[];
};

export type GameRow = {
	week: number;
	away: Scored & Tally;
	home: Scored & Tally;
	kind: string;
	conferences: string[];
	section?: string;
};

export type OverviewBody = {
	tab: "overview";
	// The national championship final, once it is played
	headline: Headline | undefined;
	top: Top25Row[];
	awards: AwardRow[] | undefined;
	// The latest week's best games while the season is in play
	games: Headline[];
	leaders: LeaderBoard[];
	// The top of the class that leaves after this season, which only the season in play has
	draftClass?: DraftPreview;
};

export type ScoresBody = {
	tab: "scores";
	kept: boolean;
	conferences: string[];
	weeks: { week: number; games: GameRow[]; byes: Record<string, number> }[];
};

export type StandingRow = CollegeStanding & {
	name: string;
	abbrev: string;
	rank?: number;
};

export type StandingGroup = {
	conference: string;
	division: string;
	teams: StandingRow[];
};

type StandingsBody = { tab: "standings"; groups: StandingGroup[] };

export type Movement =
	| { kind: "same" }
	| { kind: "new" }
	| { kind: "up"; places: number }
	| { kind: "down"; places: number };

export type LastGame = {
	won: boolean;
	pts: number;
	oppPts: number;
	opponent: string;
};

type RankingRow = Top25Row & {
	// Absent in the preseason, when the number is only the programs' hidden prestige
	rating?: number;
	move: Movement;
	last?: LastGame;
};

export type RankingsBody = {
	tab: "rankings";
	week: number;
	rows: RankingRow[];
	dropped: Program[];
};

export type BracketSide = Program & {
	seed: number;
	pts?: number;
	outcome?: "won" | "lost";
};

export type BracketSlot = {
	teams: [BracketSide | undefined, BracketSide | undefined];
	bye: boolean;
};

export type BracketRound = { key: string; label: string; slots: BracketSlot[] };

export type BracketData = { rounds: BracketRound[]; champion?: BracketSide };

export type PostGameRow = {
	week: number;
	label: string;
	away: Ranked & { pts?: number };
	home: Ranked & { pts?: number };
};

export type SeedRow = Program & { seed: number };

export type PostseasonBody = {
	tab: "postseason";
	started: boolean;
	field: SeedRow[];
	bracket: BracketData | undefined;
	titleGames: PostGameRow[];
	bowls: PostGameRow[];
};

export type CollegeBody =
	| OverviewBody
	| ScoresBody
	| StandingsBody
	| RankingsBody
	| PostseasonBody;
