import type { Range } from "@fne/kernel";

export const BOARD_TAGS = ["must", "sleeper", "avoid"] as const;
export type BoardTag = (typeof BOARD_TAGS)[number];

export const TIERS_MAX = 12;
export const TIER_NAME_MAX = 40;

export type BoardTier = { id: number; name: string };

export type BoardEntry = { pid: number; tier: number; tag?: BoardTag };

export type MockPick = {
	round: number;
	pick: number;
	tid: number;
	pid: number;
	// The pick came from the user's own board rather than the public model
	fromBoard: boolean;
};

export type MockRun = {
	season: number;
	phase: number;
	// How many players of the class had been drafted when it ran, so a pick made since marks it out of date
	drafted: number;
	// The order was projected from the standings, because pick numbers were not set yet
	projectedOrder: boolean;
	picks: MockPick[];
};

// One record per draft year, so last year's board stays as history
export type DraftBoard = {
	draftYear: number;
	tiers: BoardTier[];
	entries: BoardEntry[];
	mock?: MockRun;
};

export type BoardProspect = {
	pid: number;
	name: string;
	pos: string;
	age: number;
	college: string | undefined;
	// The program's abbreviation, which names its logo
	collegeAbbrev: string | undefined;
	publicRank: number;
	round: string;
	ovr: Range;
	pot: Range | undefined;
	watch: boolean;
	note: string | undefined;
	drafted: { tid: number; round: number; pick: number } | undefined;
};

export type RankedProspect = BoardEntry & {
	rank: number;
	prospect: BoardProspect;
};

export type MockSlot = {
	round: number;
	pick: number;
	tid: number;
	mine: boolean;
	fromBoard: boolean;
	prospect: BoardProspect;
	// Where the player sits on the user's board, if he is on it
	boardRank: number | undefined;
	// For the user's picks, the best of the user's board still there when the pick came up
	alsoThere: BoardProspect[];
};

export type MockView = {
	stale: boolean;
	projectedOrder: boolean;
	slots: MockSlot[];
};

export type UserSlot = {
	round: number;
	pick: number;
	projected: boolean;
	// The team the pick came from, when it was traded in
	originalTid: number;
};

// What the board is for right now: finding prospects while they play college, ranking them before the draft, and picking on draft day
export type BoardStage = "college" | "preDraft" | "draft";

export type DraftBoardView = {
	draftYear: number;
	inCollege: boolean;
	// The college class is still being put together, so there is nobody to rank yet
	building: boolean;
	tiers: BoardTier[];
	ranked: RankedProspect[];
	// Everyone else in the class, in public order
	unranked: BoardProspect[];
	positions: string[];
	// A starter's ovr at each position on the user's team, which turns an estimate into a role
	references: Record<string, number | undefined>;
	// The user's roster needs by position, most urgent first
	needs: string[];
	userSlots: UserSlot[];
	stage: BoardStage;
	mock: MockView | undefined;
};

// Updates sent from the UI replace the whole board, which is one small record
export type DraftBoardEdit = Pick<
	DraftBoard,
	"draftYear" | "tiers" | "entries"
>;
