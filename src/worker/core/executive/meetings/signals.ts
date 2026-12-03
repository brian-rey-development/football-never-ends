import { clamp } from "@fne/kernel";
import type { Executive } from "../../../../common/executiveTypes.ts";
import { ATTRIBUTE_CENTER } from "../kernel/attributes/engine.ts";
import { relationship, type MemoryClock } from "../kernel/memory.ts";
import type { Signals } from "./outcome.ts";
import { openTenureOf } from "../kernel/tenure.ts";

export type MeetingFacts = {
	// Share of games won, this season once a few are played and last season before that
	winPct?: number;
	// Sum of the owner's three moods for the user's team
	ownerMood?: number;
	// Share of games the head coach has won with the user's team over the whole tenure
	coachWinPct?: number;
};

// A mood total of 0.5 is an owner who is content, and the one he is fired at, minus one, sits a span below it
const MOOD_NORM = 0.5;
const MOOD_SPAN = 1.5;

// A trait at either end of its range reads as 1 or minus 1
const centered = (trait: number) =>
	clamp((trait - ATTRIBUTE_CENTER) * 2, -1, 1);

export const moodSignal = (total: number | undefined) =>
	total === undefined ? 0 : clamp((total - MOOD_NORM) / MOOD_SPAN, -1, 1);

const recordSignal = (winPct: number | undefined) =>
	winPct === undefined ? 0 : centered(winPct);

const rapportOf = (person: Executive) =>
	openTenureOf(person)?.rapport ?? ATTRIBUTE_CENTER;

const traitSignals = (person: Executive): Signals => {
	if (person.role === "owner") {
		const { ambition, patience, frugality, involvement } = person.traits;
		return {
			ambition: centered(ambition),
			patience: centered(patience),
			frugality: centered(frugality),
			involvement: centered(involvement),
		};
	}
	if (person.role === "coach") {
		const t = person.traits;
		return {
			development: centered(t.development),
			offense: centered(t.offense),
			defense: centered(t.defense),
			aggressiveness: centered(t.aggressiveness),
			youth: centered(t.youth),
			rapport: centered(rapportOf(person)),
		};
	}
	const { candor, activity, winNow } = person.traits;
	return {
		candor: centered(candor),
		activity: centered(activity),
		winNow: centered(winNow),
	};
};

export const signalsFor = (
	person: Executive,
	facts: MeetingFacts,
	now: MemoryClock,
): Signals => ({
	...traitSignals(person),
	record: recordSignal(facts.winPct),
	coachRecord: recordSignal(facts.coachWinPct ?? facts.winPct),
	mood: person.role === "owner" ? moodSignal(facts.ownerMood) : 0,
	relationship: relationship(person.memories, now) ?? 0,
});
