import { clamp01 } from "@fne/kernel";
import type {
	BudgetExpense,
	MeetingApproach,
	MeetingChoice,
	MeetingOutcome,
	MeetingTopic,
} from "../../../../common/meetingsTypes.ts";
import type {
	CoachExecutive,
	OffenseScheme,
	TrainingFocus,
} from "../../../../common/executiveTypes.ts";
import { planTermFor } from "../owner/plan.ts";
import type { MeetingPerson } from "../kernel/roles.ts";
import { approachSpec, isAgreed } from "./outcome.ts";

export type MeetingEffect =
	| { kind: "budget"; expense: BudgetExpense; levels: number }
	| { kind: "ownerMood"; amount: number }
	| { kind: "plan"; direction: "contend" | "rebuild" }
	| { kind: "fireCoach" }
	| { kind: "keepCoach" }
	| { kind: "training"; focus: TrainingFocus }
	| { kind: "youth"; amount: number }
	| { kind: "scheme"; offense: OffenseScheme }
	| { kind: "rapport"; amount: number };

// Budget levels run 1 to 100 with 34 at no effect, so ten levels is a clear step without moving a club from the bottom of the league to the top
export const BUDGET_STEP_LEVELS = 10;
// A yes through gritted teeth gives half of what was asked
export const RELUCTANT_SHARE = 0.5;
// Winning mood is capped at 1 and a season of one win more than .500 is worth about 0.03, so 0.05 is about two wins of goodwill
export const PATIENCE_MOOD_NUDGE = 0.05;
// The coach's hidden youth style moves this far at most per yes, so only repeated talks change who he plays
export const YOUTH_NUDGE = 0.02;
// A public vote of confidence moves the coach's rapport with the GM by a tenth of the distance from neutral to the top
const RAPPORT_NUDGE = 0.05;

const share = (outcome: MeetingOutcome) =>
	outcome === "agreedReluctantly" ? RELUCTANT_SHARE : 1;

const OWNER_EFFECTS: Partial<
	Record<MeetingTopic, (i: Input, scale: number) => MeetingEffect | undefined>
> = {
	budget: (i, scale) =>
		i.choice === "coaching" || i.choice === "facilities"
			? {
					kind: "budget",
					expense: i.choice,
					levels: BUDGET_STEP_LEVELS * scale,
				}
			: undefined,
	patience: (_i, scale) => ({
		kind: "ownerMood",
		amount: PATIENCE_MOOD_NUDGE * scale,
	}),
	plan: (i) =>
		i.approach === "contend" || i.approach === "rebuild"
			? { kind: "plan", direction: i.approach }
			: undefined,
	coachJob: (i) =>
		i.approach === "fire" ? { kind: "fireCoach" } : { kind: "keepCoach" },
};

const COACH_EFFECTS: Partial<
	Record<MeetingTopic, (i: Input, scale: number) => MeetingEffect | undefined>
> = {
	training: (i) => ({
		kind: "training",
		focus: i.choice as TrainingFocus,
	}),
	youngPlayer: () => ({ kind: "youth", amount: YOUTH_NUDGE }),
	scheme: (i) => ({ kind: "scheme", offense: i.choice as OffenseScheme }),
	confidence: (i, scale) =>
		i.approach === "back"
			? { kind: "rapport", amount: RAPPORT_NUDGE * scale }
			: undefined,
};

type Input = {
	topic: MeetingTopic;
	approach: MeetingApproach;
	outcome: MeetingOutcome;
	choice?: MeetingChoice;
};

// Only a yes changes the game, and a harder push that lands changes more
export const effectOf = (input: Input): MeetingEffect | undefined => {
	if (!isAgreed(input.outcome)) {
		return undefined;
	}
	const stake = approachSpec(input.topic, input.approach)?.stake ?? 1;
	const scale = share(input.outcome) * stake;
	const make = OWNER_EFFECTS[input.topic] ?? COACH_EFFECTS[input.topic];
	return make?.(input, scale);
};

const EXPENSE_NAME: Record<BudgetExpense, string> = {
	coaching: "Coaching",
	facilities: "Facilities",
};

// When the talk happened, which decides whether a plan starts this season or the next
export type EffectMoment = { season: number; phase: number };

const describePlan = (
	direction: "contend" | "rebuild",
	when: EffectMoment | undefined,
) => {
	const base =
		direction === "contend"
			? "The owner backs a push to contend"
			: "The owner backs a two-season rebuild";
	const starts =
		when && planTermFor(direction, when.season, when.phase).from > when.season;
	return starts ? `${base}, starting next season` : base;
};

export const describeEffect = (
	effect: MeetingEffect,
	when?: EffectMoment,
): string => {
	switch (effect.kind) {
		case "budget":
			return `${EXPENSE_NAME[effect.expense]} spending goes up this season`;
		case "ownerMood":
			return "The owner will give the team more time";
		case "plan":
			return describePlan(effect.direction, when);
		case "fireCoach":
			return "The owner approved letting the head coach go";
		case "keepCoach":
			return "The owner will stand by the head coach";
		case "training":
			return "The training plan changes focus";
		case "youth":
			return "The head coach will play young players more";
		case "scheme":
			return "The head coach switches the offense";
		case "rapport":
			return "The head coach feels backed";
	}
};

const DEFAULT_RAPPORT = 0.5;

const withRapport = (coach: CoachExecutive, amount: number): CoachExecutive => {
	let moved = false;
	const tenures = coach.tenures.map((tenure) => {
		if (moved || tenure.end !== undefined) {
			return tenure;
		}
		moved = true;
		return {
			...tenure,
			rapport: clamp01((tenure.rapport ?? DEFAULT_RAPPORT) + amount),
		};
	});
	return { ...coach, tenures };
};

// The part of an effect that lives on the person's own record, written in the same step as the memory
export const applyToPerson = (
	person: MeetingPerson,
	effect: MeetingEffect | undefined,
): MeetingPerson => {
	if (person.role !== "coach" || effect === undefined) {
		return person;
	}
	switch (effect.kind) {
		case "scheme":
			return {
				...person,
				scheme: { ...person.scheme, offense: effect.offense },
			};
		case "youth":
			return {
				...person,
				traits: {
					...person.traits,
					youth: clamp01(person.traits.youth + effect.amount),
				},
			};
		case "rapport":
			return withRapport(person, effect.amount);
		default:
			return person;
	}
};
