import type {
	MeetingApproach,
	MeetingOutcome,
	MeetingTopic,
	PlayerStance,
} from "../../../../../common/meetingsTypes.ts";

export type FactSlot =
	| "team"
	| "rival"
	| "expense"
	| "rank"
	| "record"
	| "lastRecord"
	| "coach"
	| "focus"
	| "scheme"
	| "player";

export type Form = "winning" | "losing";

// A variant is used only when everything it asks for holds, and each tag it carries makes it likelier for the person it fits
export type LineVariant = {
	text: string;
	approach?: readonly MeetingApproach[];
	archetype?: readonly string[];
	form?: Form;
	stance?: PlayerStance;
};

type TopicLines = Record<MeetingOutcome, readonly LineVariant[]>;

export type LineTable = Partial<Record<MeetingTopic, TopicLines>>;
