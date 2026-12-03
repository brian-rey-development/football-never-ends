// This module imports nothing, so the frame import tool can load it under the
// node project. frames.ts checks that these lists match the game's types.
export const QUOTE_OCCASIONS = [
	"tradeCompleted",
	"draftNight",
	"tradeDeadline",
	"seasonEnd",
	"signing",
] as const;

type QuoteOccasion = (typeof QUOTE_OCCASIONS)[number];

export const FRAME_ARCHETYPES = [
	"gambler",
	"draftBuilder",
	"accountant",
	"traditionalist",
	"opportunist",
] as const;

type ExecutiveArchetype = (typeof FRAME_ARCHETYPES)[number];

export const OCCASION_INTENTS = [
	"justifyPrice",
	"praisePlayer",
	"talkPlan",
	"dodge",
	"lockerRoom",
] as const;

export const QUOTE_INTENTS = [
	...OCCASION_INTENTS,
	"aboutPartner",
	"aftermath",
] as const;

export type QuoteIntent = (typeof QUOTE_INTENTS)[number];

const PRONOUN_KEYS = ["he", "He", "him", "his", "His"] as const;

export const GENDERED_KEYS = [...PRONOUN_KEYS, "guys"] as const;

export type GenderedKey = (typeof GENDERED_KEYS)[number];

export const QUOTE_FACT_KEYS = [
	"playerName",
	"playerLastName",
	"playerAge",
	"position",
	"positionName",
	"positionRoom",
	"record",
	"recordLastSeason",
	"round",
	"aRound",
	"pickNumber",
	"pickSeason",
	"contractYears",
	"partnerRegion",
	"partnerGmFirst",
	"partnerGmLast",
	"priorDeals",
	"teamRegion",
	"aftermath",
	...GENDERED_KEYS,
] as const;

export type QuoteFactKey = (typeof QUOTE_FACT_KEYS)[number];

export type QuoteBluntness = "blunt" | "diplomatic";

export type QuoteTone = "warm" | "neutral" | "cold";

export const QUOTE_TOPICS = [
	"price",
	"grade",
	"secrecy",
	"deferral",
	"tape",
	"coaches",
	"scouts",
	"draftPick",
	"age",
	"partner",
	"room",
	"history",
	"fit",
	"future",
] as const;

export type QuoteTopic = (typeof QUOTE_TOPICS)[number];

// A frame that is only true under a condition names it here, and the selector
// skips the frame when the event's facts do not meet it. pickSent needs a pick
// in the event, earlyPick a first or second round pick, the age guards a
// player age below 27 or above 29, and the record guards a record above or
// below .500.
export const FRAME_REQUIREMENTS = [
	"pickSent",
	"earlyPick",
	"ageUnder27",
	"ageOver29",
	"winningRecord",
	"losingRecord",
	"recordChanged",
] as const;

export type FrameRequirement = (typeof FRAME_REQUIREMENTS)[number];

export type QuoteFrame = {
	id: string;
	occasions: QuoteOccasion[];
	intent: QuoteIntent;
	candid: boolean;
	register: "plain" | "formal";
	part: "lead" | "body" | "close";
	text: string;
	lean?: ExecutiveArchetype[];
	bluntness?: QuoteBluntness;
	tone?: QuoteTone;
	topic?: QuoteTopic;
	requires?: FrameRequirement[];
	joke?: true;
	// Set by the importer from a row's sidecar entry, the one record that a trade frame may name the round without an early pick
	allowRound?: true;
	imported?: true;
};

const PLAYER_FACTS = [
	"playerName",
	"playerLastName",
	"playerAge",
	"position",
	"positionName",
	"positionRoom",
	...GENDERED_KEYS,
] as const;

// Fact contract. Player facts and the gendered slots name the player the GM
// acquired, drafted or signed, and in a trade round, aRound and pickSeason name
// a pick the GM sent away. aRound is the round with its article ("an eighth").
// Frames only claim what the event carries. A trade may send no first and may
// happen in the offseason, a signing may come in season or right after the
// draft, a draft pick may be a late one with no trade up, and contractYears
// may be "one". Deadline and season-end frames never assume a winning or
// losing record. tradeDeadline fires only for a team that made no trade in the
// deadline window, so its frames may call the deadline quiet. Candid frames
// never claim what game state records, such as roster moves, picks moved,
// records, trade history between teams or money amounts. Private scouting
// history, meetings and conversations are color and stay allowed. Guarded
// frames may say what game state contradicts when the line disguises or
// deflects, because that is the candor trait the player sees. Opinions of the
// GM's own roster or culture are allowed in both pools, and no frame ever
// contradicts what a slot means. Aftermath frames replace the occasion pool,
// so their player facts name the player in the deal that went badly, and they
// never assume which side that player ended up on or what kind of aftermath it
// was. priorDeals is a number word of at least "one", contractYears a number
// word of at most "five", and aftermath a lowercase noun phrase such as "the
// knee injury". Lowercase slots never open a sentence.
export const OCCASION_FACTS: Record<QuoteOccasion, readonly QuoteFactKey[]> = {
	tradeCompleted: [
		...PLAYER_FACTS,
		"record",
		"recordLastSeason",
		"round",
		"aRound",
		"pickSeason",
		"partnerRegion",
		"partnerGmFirst",
		"partnerGmLast",
		"priorDeals",
		"teamRegion",
	],
	draftNight: [
		...PLAYER_FACTS,
		"round",
		"aRound",
		"pickNumber",
		"pickSeason",
		"recordLastSeason",
		"teamRegion",
	],
	tradeDeadline: [
		"record",
		"recordLastSeason",
		"position",
		"positionName",
		"positionRoom",
		"teamRegion",
		"guys",
	],
	seasonEnd: ["record", "recordLastSeason", "teamRegion", "guys"],
	signing: [
		...PLAYER_FACTS,
		"record",
		"recordLastSeason",
		"contractYears",
		"teamRegion",
	],
};

export const AFTERMATH_FACTS: readonly QuoteFactKey[] = [
	"aftermath",
	"playerName",
	"playerLastName",
	...GENDERED_KEYS,
];
