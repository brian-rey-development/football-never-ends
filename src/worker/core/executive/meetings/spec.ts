import { PHASE } from "../../../../common/constants.ts";
import type {
	MeetingApproach,
	MeetingCounterpart,
	MeetingTopic,
} from "../../../../common/meetingsTypes.ts";
import type {
	OffenseScheme,
	TrainingFocus,
} from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { OFFENSE_SCHEMES } from "../kernel/coachSpec.ts";

// Every centered input a topic can weigh, each in -1 to 1 with 0 the norm
export type Signal =
	| "ambition"
	| "patience"
	| "frugality"
	| "involvement"
	| "development"
	| "offense"
	| "defense"
	| "aggressiveness"
	| "youth"
	| "candor"
	| "activity"
	| "winNow"
	| "record"
	| "coachRecord"
	| "mood"
	| "relationship"
	| "rapport";

export type Weights = Partial<Record<Signal, number>>;

export type PhaseGroup = "preseason" | "regular" | "playoffs" | "offseason";

// stake sizes both what an approach wins and what a refusal costs, so pushing harder is a real trade
export type ApproachSpec = {
	stake: number;
	shift: number;
	weights?: Weights;
};

type ChoiceKind = "expense" | "focus" | "offense";

export type TopicSpec = {
	counterpart: MeetingCounterpart;
	base: number;
	weights: Weights;
	phase?: Partial<Record<PhaseGroup, number>>;
	archetype?: Record<string, number>;
	choice?: ChoiceKind;
	choiceShift?: Record<string, number>;
	// Multiplies how much a meeting moves the relationship, for topics whose point is the relationship
	warmth?: number;
	approaches: Partial<Record<MeetingApproach, ApproachSpec>>;
};

// A plain ask is the unit that stake and cost are measured in
const SOFT_STAKE = 1;
// Insisting wins 60 percent more when it lands and costs 60 percent more when it does not
const FIRM_STAKE = 1.6;
// Backing a direction or a firing is a bigger ask than a budget line, but not a pushed one
const PLAN_STAKE = 1.3;
// What pushing costs in log odds, about 12 points of probability near an even chance
const FIRM_SHIFT = -0.5;

const ASK: ApproachSpec = { stake: SOFT_STAKE, shift: 0 };
const INSIST: ApproachSpec = { stake: FIRM_STAKE, shift: FIRM_SHIFT };

// Weights are log odds per unit of a signal that runs from -1 to 1. A trait at its extreme moves the odds by its weight, so a weight of 2 is about 40 points of probability near an even chance, and the weights of one are a nudge.
export const TOPIC_SPECS: Record<MeetingTopic, TopicSpec> = {
	budget: {
		counterpart: "owner",
		base: 0.1,
		weights: {
			frugality: -2.2,
			ambition: 1,
			record: 1,
			mood: 0.8,
			relationship: 1.2,
			involvement: -0.4,
		},
		phase: { offseason: 0.3, preseason: 0.3, playoffs: -0.3 },
		choice: "expense",
		choiceShift: { facilities: -0.3 },
		approaches: { ask: ASK, insist: INSIST },
	},
	patience: {
		counterpart: "owner",
		base: -0.2,
		weights: { patience: 2.4, ambition: -1.4, mood: 1, relationship: 1.2 },
		approaches: {
			ask: ASK,
			promise: { stake: FIRM_STAKE, shift: -0.3, weights: { record: 0.6 } },
		},
	},
	plan: {
		counterpart: "owner",
		base: 0,
		weights: { involvement: -1, relationship: 1, mood: 0.5 },
		approaches: {
			contend: {
				stake: PLAN_STAKE,
				shift: 0,
				weights: { ambition: 1.6, record: 1.4, patience: -0.2 },
			},
			rebuild: {
				stake: PLAN_STAKE,
				shift: 0,
				weights: { patience: 1.8, ambition: -1.2, record: -1.2 },
			},
		},
	},
	coachJob: {
		counterpart: "owner",
		base: 0,
		weights: { relationship: 1 },
		approaches: {
			keep: {
				stake: SOFT_STAKE,
				shift: 0.4,
				weights: { patience: 1.4, coachRecord: 1.6, involvement: -0.6 },
			},
			fire: {
				stake: PLAN_STAKE,
				shift: -0.8,
				weights: {
					ambition: 1.2,
					coachRecord: -2.4,
					involvement: 1.2,
					patience: -0.6,
				},
			},
		},
	},
	training: {
		counterpart: "coach",
		base: 0.2,
		weights: { rapport: 1.6, relationship: 1.2, record: 0.4, development: 0.8 },
		phase: { preseason: 0.4, offseason: 0.4, playoffs: -0.4 },
		archetype: { teacher: 0.5, motivator: 0.3, gameManager: -0.4 },
		choice: "focus",
		approaches: { ask: ASK, insist: INSIST },
	},
	youngPlayer: {
		counterpart: "coach",
		base: -0.1,
		weights: { youth: 3, rapport: 1, relationship: 1.2, record: -0.8 },
		archetype: { teacher: 0.5, gameManager: -0.4 },
		approaches: { ask: ASK, insist: INSIST },
	},
	scheme: {
		counterpart: "coach",
		base: -0.4,
		weights: { offense: -1.6, rapport: 1.8, relationship: 1, record: -1.2 },
		phase: { preseason: 0.4, offseason: 0.2, regular: -0.5, playoffs: -0.8 },
		archetype: { offensiveMind: -0.6, teacher: 0.3 },
		choice: "offense",
		approaches: { ask: ASK, insist: INSIST },
	},
	confidence: {
		counterpart: "coach",
		base: 0,
		weights: { relationship: 1 },
		approaches: {
			back: {
				stake: SOFT_STAKE,
				shift: 1.2,
				weights: { rapport: 0.8 },
			},
			challenge: {
				stake: 1.5,
				shift: -0.3,
				weights: { aggressiveness: -1.5, rapport: 1.4, record: 0.8 },
			},
		},
	},
	tradeTalks: {
		counterpart: "gm",
		base: -0.1,
		weights: { activity: 1.8, relationship: 1.4, winNow: 0.4, candor: 0.2 },
		phase: { preseason: 0.3, regular: 0.3 },
		approaches: { ask: ASK, press: { stake: 1.5, shift: -0.4 } },
	},
	grievance: {
		counterpart: "gm",
		base: 0.6,
		weights: { candor: 1.2, relationship: 1.6 },
		warmth: 1.8,
		approaches: {
			own: { stake: SOFT_STAKE, shift: 0.2, weights: { candor: 1 } },
			explain: { stake: SOFT_STAKE, shift: -0.1 },
		},
	},
	askPlayer: {
		counterpart: "gm",
		base: 0.3,
		weights: { candor: 2, relationship: 1.2, activity: 0.3 },
		approaches: { ask: ASK, press: { stake: 1.5, shift: -0.4 } },
	},
};

export const TOPICS_BY_COUNTERPART: Record<
	MeetingCounterpart,
	readonly MeetingTopic[]
> = {
	owner: ["budget", "patience", "plan", "coachJob"],
	coach: ["training", "youngPlayer", "scheme", "confidence"],
	gm: ["tradeTalks", "grievance", "askPlayer"],
};

const approachesByTopic = () => {
	const out = {} as Record<MeetingTopic, readonly MeetingApproach[]>;
	for (const topic of Object.keys(TOPIC_SPECS) as MeetingTopic[]) {
		out[topic] = Object.keys(
			TOPIC_SPECS[topic].approaches,
		) as MeetingApproach[];
	}
	return out;
};

export const APPROACHES_BY_TOPIC = approachesByTopic();

export const EXPENSE_CHOICES = ["coaching", "facilities"] as const;

export const FOCUS_CHOICES = [
	"balanced",
	"passing",
	"rushing",
	"blocking",
	"passRush",
	"runDefense",
	"coverage",
	"conditioning",
	"kicking",
] as const satisfies readonly TrainingFocus[];

export const OFFENSE_CHOICES: readonly OffenseScheme[] = OFFENSE_SCHEMES;

// Part of every meeting's seed, so never reorder or renumber
export const TOPIC_CODE: Record<MeetingTopic, number> = {
	budget: 1,
	patience: 2,
	plan: 3,
	coachJob: 4,
	training: 5,
	youngPlayer: 6,
	scheme: 7,
	confidence: 8,
	tradeTalks: 9,
	grievance: 10,
	askPlayer: 11,
};

export const isDraftPhase = (phase: Phase) =>
	phase === PHASE.EXPANSION_DRAFT || phase === PHASE.FANTASY_DRAFT;

export const phaseGroup = (phase: Phase): PhaseGroup => {
	if (phase === PHASE.PRESEASON) {
		return "preseason";
	}
	if (phase === PHASE.PLAYOFFS) {
		return "playoffs";
	}
	return phase === PHASE.REGULAR_SEASON || phase === PHASE.AFTER_TRADE_DEADLINE
		? "regular"
		: "offseason";
};

export const tradeWindowClosed = (phase: Phase) =>
	phase === PHASE.AFTER_TRADE_DEADLINE || phase === PHASE.PLAYOFFS;
