import { clamp, logistic } from "@fne/kernel";
import type {
	MeetingApproach,
	MeetingOutcome,
	MeetingTopic,
} from "../../../../common/meetingsTypes.ts";
import {
	TOPIC_SPECS,
	type ApproachSpec,
	type PhaseGroup,
	type Signal,
	type TopicSpec,
	type Weights,
} from "./spec.ts";

export type Signals = Partial<Record<Signal, number>>;

export type OutcomeInput = {
	topic: MeetingTopic;
	approach: MeetingApproach;
	choice?: string;
	signals: Signals;
	archetype?: string;
	phase: PhaseGroup;
};

// Keeps a sure thing from being certain, so a refusal or a yes is always possible
const MIN_ACCEPT = 0.03;
const MAX_ACCEPT = 0.97;
// A yes that lands this close to the edge of the odds is a grudging one
const RELUCTANT_MARGIN = 0.15;
// The share of the draw above the odds that reads as anger at the lowest stake, widened by the stake and by a cold relationship
const ANNOYED_BAND = 0.2;

export const approachSpec = (
	topic: MeetingTopic,
	approach: MeetingApproach,
): ApproachSpec | undefined => TOPIC_SPECS[topic].approaches[approach];

const weighed = (weights: Weights | undefined, signals: Signals) =>
	Object.entries(weights ?? {}).reduce(
		(sum, [key, weight]) => sum + weight * (signals[key as Signal] ?? 0),
		0,
	);

const choiceShift = (spec: TopicSpec, choice: string | undefined) =>
	choice === undefined ? 0 : (spec.choiceShift?.[choice] ?? 0);

export const acceptance = (input: OutcomeInput): number => {
	const spec = TOPIC_SPECS[input.topic];
	const approach = spec.approaches[input.approach]!;
	const logit =
		spec.base +
		approach.shift +
		choiceShift(spec, input.choice) +
		(spec.phase?.[input.phase] ?? 0) +
		(input.archetype === undefined
			? 0
			: (spec.archetype?.[input.archetype] ?? 0)) +
		weighed(spec.weights, input.signals) +
		weighed(approach.weights, input.signals);
	return clamp(logistic(logit), MIN_ACCEPT, MAX_ACCEPT);
};

const annoyedFrom = (stake: number, relationship: number) =>
	1 - ANNOYED_BAND * stake * (1 + Math.max(0, -relationship));

export const decideOutcome = (
	p: number,
	draw: number,
	stake: number,
	relationship: number,
): MeetingOutcome => {
	if (draw < p) {
		return p - draw < RELUCTANT_MARGIN ? "agreedReluctantly" : "agreed";
	}
	return draw >= Math.max(p, annoyedFrom(stake, relationship))
		? "refusedAnnoyed"
		: "refused";
};

export const isAgreed = (outcome: MeetingOutcome) =>
	outcome === "agreed" || outcome === "agreedReluctantly";

export type Feeling = { valence: number; intensity: number };

const AGREED: Feeling = { valence: 0.35, intensity: 0.35 };
const RELUCTANT: Feeling = { valence: 0.1, intensity: 0.25 };
const REFUSED: Feeling = { valence: -0.2, intensity: 0.3 };
const ANNOYED: Feeling = { valence: -0.5, intensity: 0.5 };

// A refusal stings in proportion to how hard the user pushed, a yes does not grow with the push, and a topic about the relationship itself moves it more either way
export const feelingFor = (
	outcome: MeetingOutcome,
	stake: number,
	warmth = 1,
): Feeling => {
	const base = {
		agreed: AGREED,
		agreedReluctantly: RELUCTANT,
		refused: REFUSED,
		refusedAnnoyed: ANNOYED,
	}[outcome];
	const pushed = isAgreed(outcome) ? 1 : stake;
	return {
		valence: clamp(base.valence * pushed * warmth, -1, 1),
		intensity: Math.min(1, base.intensity * warmth),
	};
};
