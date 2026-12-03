import type { OffenseScheme, TrainingFocus } from "./executiveTypes.ts";

export type MeetingCounterpart = "owner" | "coach" | "gm";

type OwnerTopic = "budget" | "patience" | "plan" | "coachJob";

type CoachTopic = "training" | "youngPlayer" | "scheme" | "confidence";

type GmTopic = "tradeTalks" | "grievance" | "askPlayer";

export type MeetingTopic = OwnerTopic | CoachTopic | GmTopic;

export type MeetingApproach =
	| "ask"
	| "insist"
	| "promise"
	| "contend"
	| "rebuild"
	| "keep"
	| "fire"
	| "back"
	| "challenge"
	| "press"
	| "own"
	| "explain";

export type MeetingOutcome =
	| "agreed"
	| "agreedReluctantly"
	| "refused"
	| "refusedAnnoyed";

export type BudgetExpense = "coaching" | "facilities";

export type MeetingChoice = BudgetExpense | TrainingFocus | OffenseScheme;

export type PlayerStance = "untouchable" | "wouldListen" | "available";

export type RelationshipWord =
	| "Trusting"
	| "Warm"
	| "Neutral"
	| "Wary"
	| "Strained";

export type MeetingBlock =
	| "draftPhase"
	| "metThisWeek"
	| "ownerLimit"
	| "tradeWindowClosed"
	| "noGrievance"
	| "budgetOff"
	| "budgetMaxed"
	| "noPressure"
	| "alreadyGranted"
	| "noYoungPlayer"
	| "noCoach"
	| "coachNew"
	| "coachWinning";

export type MeetingInvalid =
	| "unknownPerson"
	| "notYours"
	| "badTopic"
	| "badApproach"
	| "badChoice"
	| "badPlayer";

export type MeetingRefusal = MeetingBlock | MeetingInvalid;

// What a meeting leaves in the counterpart's memory, so the history can list it and the limits can read it
export type MeetingRecord = {
	topic: MeetingTopic;
	approach: MeetingApproach;
	outcome: MeetingOutcome;
	choice?: MeetingChoice;
	line: string;
};

export type MeetingRequest = {
	eid: number;
	topic: MeetingTopic;
	approach: MeetingApproach;
	choice?: MeetingChoice;
	pid?: number;
};

export type MeetingResult =
	| {
			ok: true;
			outcome: MeetingOutcome;
			line: string;
			effect?: string;
			stance?: PlayerStance;
			relationship: RelationshipWord;
	  }
	| { ok: false; reason: MeetingRefusal };

// Rows from before the choice was kept leave it out
export type MeetingRow = {
	season: number;
	week: number;
	topic: MeetingTopic;
	approach: MeetingApproach;
	outcome: MeetingOutcome;
	choice?: MeetingChoice;
	line: string;
};

export type MeetingTopicOption = {
	topic: MeetingTopic;
	approaches: MeetingApproach[];
	choices?: MeetingChoice[];
	needsPlayer?: true;
	available: boolean;
	reason?: MeetingBlock;
	approachBlocks?: Partial<Record<MeetingApproach, MeetingBlock>>;
	coachCase?: MeetingCoachCase;
};

// The head coach's time and results with the user's team, which an owner weighs before a firing
export type MeetingCoachCase = {
	isNew: boolean;
	winning: boolean;
	since: number;
	won: number;
	lost: number;
	tied: number;
	playoffs: number;
};

export type MeetingOptions = {
	eid: number;
	role: MeetingCounterpart;
	relationship: RelationshipWord;
	topics: MeetingTopicOption[];
	last?: MeetingRow;
};
