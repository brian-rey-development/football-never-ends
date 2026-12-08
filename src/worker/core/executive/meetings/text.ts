import type {
	MeetingApproach,
	MeetingCounterpart,
	MeetingOutcome,
	MeetingTopic,
	PlayerStance,
} from "../../../../common/meetingsTypes.ts";
import type { ExecutiveVoice } from "../../../../common/executiveTypes.ts";
import { lowerFirst } from "../text/quotes/render.ts";
import { sampleCumSum } from "../kernel/rng.ts";
import { TICS } from "../text/voice.ts";
import { COACH_LINES } from "./lines/coach.ts";
import { GM_LINES } from "./lines/gm.ts";
import { OWNER_LINES } from "./lines/owner.ts";
import type { FactSlot, Form, LineTable, LineVariant } from "./lines/types.ts";

export type LineFacts = Partial<Record<FactSlot, string>>;

export type LineRequest = {
	counterpart: MeetingCounterpart;
	topic: MeetingTopic;
	outcome: MeetingOutcome;
	approach: MeetingApproach;
	archetype?: string;
	facts: LineFacts;
	form?: Form;
	stance?: PlayerStance;
	voice?: ExecutiveVoice;
	rng: () => number;
};

export const LINE_TABLES: Record<MeetingCounterpart, LineTable> = {
	owner: OWNER_LINES,
	coach: COACH_LINES,
	gm: GM_LINES,
};

// How much more a tag that fits makes a variant likely, and how much less a tag for somebody else
const FIT_BOOST = 3;
const MISFIT_FADE = 0.4;
const APPROACH_BOOST = 2;
const FORM_BOOST = 2;
const SLOT = /{(\w+)}/g;

export const slotsOf = (text: string) =>
	[...text.matchAll(SLOT)].map((match) => match[1] as FactSlot);

const hasFacts = (variant: LineVariant, facts: LineFacts) =>
	slotsOf(variant.text).every((slot) => facts[slot] !== undefined);

const fits = (variant: LineVariant, request: LineRequest) =>
	(variant.approach === undefined ||
		variant.approach.includes(request.approach)) &&
	(variant.form === undefined || variant.form === request.form) &&
	(variant.stance === undefined || variant.stance === request.stance);

const weightOf = (variant: LineVariant, archetype: string | undefined) => {
	let weight = 1;
	if (variant.archetype !== undefined) {
		weight *= variant.archetype.includes(archetype ?? "")
			? FIT_BOOST
			: MISFIT_FADE;
	}
	if (variant.approach !== undefined) {
		weight *= APPROACH_BOOST;
	}
	return variant.form === undefined ? weight : weight * FORM_BOOST;
};

export const candidates = (request: LineRequest): readonly LineVariant[] => {
	const all = LINE_TABLES[request.counterpart][request.topic]![request.outcome];
	return all.filter(
		(variant) => hasFacts(variant, request.facts) && fits(variant, request),
	);
};

const fill = (text: string, facts: LineFacts) =>
	text.replace(SLOT, (_, slot: string) => facts[slot as FactSlot] ?? "");

const OPENER_TICS = TICS.filter(
	(tic) => tic.places.includes("opener") && tic.candor !== true,
);

// A GM's habit goes in front of the line when he has one that opens a sentence, as often as he uses it elsewhere
const withTic = (text: string, voice: ExecutiveVoice, rng: () => number) => {
	const own = OPENER_TICS.find((tic) => voice.tics.includes(tic.id));
	if (own === undefined || rng() >= voice.ticRate) {
		return text;
	}
	return `${own.text}, ${lowerFirst(text)}`;
};

export const renderLine = (request: LineRequest): string => {
	const pool = candidates(request);
	if (pool.length === 0) {
		throw new Error(`No line for ${request.topic} ${request.outcome}`);
	}
	let total = 0;
	const rows = pool.map((variant): [LineVariant, number] => {
		total += weightOf(variant, request.archetype);
		return [variant, total];
	});
	const picked = sampleCumSum(request.rng, rows);
	// The habit goes on the template, where a name is still a slot and so is never lowercased
	const text =
		request.voice === undefined
			? picked.text
			: withTic(picked.text, request.voice, request.rng);
	return fill(text, request.facts);
};
