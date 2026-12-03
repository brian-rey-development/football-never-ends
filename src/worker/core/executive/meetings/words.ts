import type { RelationshipWord } from "../../../../common/meetingsTypes.ts";
import { moodSignal } from "./signals.ts";

export const TRUSTING_ABOVE = 0.6;
export const WARM_ABOVE = 0.25;
export const NEUTRAL_FROM = -0.2;
export const WARY_FROM = -0.5;

// With no memories of the user an owner's word rests on his mood alone, and that guess is held back so a good season does not read as trust
const MOOD_ONLY_SHARE = 0.6;
// How much of an owner's word comes from his mood once there are memories
const MOOD_SHARE = 0.3;

export type WordInput = {
	// The memory relationship, undefined when nothing is remembered
	relationship: number | undefined;
	// Only for owners, the mood total of the user's team
	ownerMood?: number;
};

const blended = ({ relationship, ownerMood }: WordInput) => {
	if (ownerMood === undefined) {
		return relationship ?? 0;
	}
	const mood = moodSignal(ownerMood);
	return relationship === undefined
		? mood * MOOD_ONLY_SHARE
		: relationship * (1 - MOOD_SHARE) + mood * MOOD_SHARE;
};

export const relationshipWord = (input: WordInput): RelationshipWord => {
	const x = blended(input);
	if (x > TRUSTING_ABOVE) {
		return "Trusting";
	}
	if (x > WARM_ABOVE) {
		return "Warm";
	}
	if (x >= NEUTRAL_FROM) {
		return "Neutral";
	}
	return x >= WARY_FROM ? "Wary" : "Strained";
};
