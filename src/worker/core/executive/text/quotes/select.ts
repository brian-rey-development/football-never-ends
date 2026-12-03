import { pickWeighted } from "@fne/kernel";
import type {
	ExecutiveArchetype,
	ExecutiveTraits,
	ExecutiveVoice,
	QuoteOccasion,
} from "../../../../../common/executiveTypes.ts";
import { sharesPhrase, variants } from "./phrases.ts";
import { inRotation } from "./rotation.ts";
import { wordCount } from "./render.ts";
import { endsOnTalkTag } from "./tics.ts";
import { quoteFrames, fromCorpus } from "./corpus.ts";
import {
	GENDERED_KEYS,
	QUOTE_INTENTS,
	type QuoteFrame,
	type QuoteIntent,
	type QuoteTone,
} from "./frames/schema.ts";

export type SelectContext = {
	archetype: ExecutiveArchetype;
	traits: ExecutiveTraits;
	voice: ExecutiveVoice;
	occasion: QuoteOccasion;
	relationship?: number;
	slotKeys: ReadonlySet<string>;
	aftermath: boolean;
	meets: (requires: QuoteFrame["requires"]) => boolean;
	isFree: (frame: QuoteFrame) => boolean;
	lastOrder: (id: string) => number | undefined;
	quotesSoFar: number;
	freshness: (id: string) => number;
	excluded: ReadonlySet<string>;
	render: (text: string) => string;
	rng: () => number;
};

export type QuotePlan = {
	intent: QuoteIntent;
	candid: boolean;
	frames: QuoteFrame[];
};

const MIN_WEIGHT = 0.05;
const TRAIT_SCALE = 2;
const LEAN_BOOST = 3;
const LEAN_CONFLICT = 0.3;
const PARTNER_WEIGHT_RELATED = 1.5;
const PARTNER_WEIGHT_UNRELATED = 0.5;
// Batch 1 leads run 26 to 32 words, bodies 27 to 31 and closes 20 to 26. A
// lead plus a close always fits under 60 rendered words and a lead plus a
// body about half the time, so the longest pairings fall back to a close or
// stand alone, and a lead past 35 words is a full answer by itself.
export const MAX_QUOTE_WORDS = 60;
const MAX_PAIRED_LEAD_WORDS = 35;
const BODY_FIRST_CHANCE: Record<ExecutiveVoice["sentenceParts"], number> = {
	1: 0,
	2: 0.5,
	3: 0.75,
};
const OPENING_WORDS = 3;
const TONES: readonly QuoteTone[] = ["warm", "neutral", "cold"];
const WARM_ABOVE = 0.3;
const COLD_BELOW = -0.4;
const TAIL_MIN_FRESHNESS = 0.5;
const REPEATABLE_SLOTS: ReadonlySet<string> = new Set([
	"playerLastName",
	...GENDERED_KEYS,
]);

const SLOT = /{(\w+)}/g;

const frameSlots = fromCorpus<ReadonlyMap<string, readonly string[]>>(
	(frames) =>
		new Map(
			frames.map((frame) => [
				frame.id,
				[...frame.text.matchAll(SLOT)].map((match) => match[1]!),
			]),
		),
);

const SENTENCE = /[^!.]+/g;
const PREMISE_CORRECTION =
	/^(?:that's not (?:what happened|correct|right|accurate)|there's an assumption)/i;

const floor = (weight: number) => Math.max(MIN_WEIGHT, weight);

const slotsPresent = (frame: QuoteFrame, ctx: SelectContext) =>
	frameSlots()
		.get(frame.id)!
		.every((slot) => ctx.slotKeys.has(slot));

const isEligible = (frame: QuoteFrame, ctx: SelectContext) =>
	frame.occasions.includes(ctx.occasion) &&
	(frame.intent === "aftermath") === ctx.aftermath &&
	!ctx.excluded.has(frame.id) &&
	ctx.meets(frame.requires) &&
	slotsPresent(frame, ctx) &&
	ctx.isFree(frame);

const hasLead = (frames: readonly QuoteFrame[]) =>
	frames.some((frame) => frame.part === "lead");

const intentWeight = (intent: QuoteIntent, ctx: SelectContext) => {
	const { traits } = ctx;
	const raw: Record<QuoteIntent, number> = {
		justifyPrice: TRAIT_SCALE * traits.winNow,
		praisePlayer: 1,
		talkPlan: TRAIT_SCALE * traits.pickValue,
		dodge: TRAIT_SCALE * (1 - traits.candor),
		lockerRoom: 1,
		aboutPartner:
			ctx.relationship === undefined
				? PARTNER_WEIGHT_UNRELATED
				: PARTNER_WEIGHT_RELATED,
		aftermath: 1,
	};
	return floor(raw[intent]);
};

// A frame tagged for another archetype is what that GM would say, so it
// fades for this one instead of sounding like everybody.
const leanFactor = (frame: QuoteFrame, archetype: ExecutiveArchetype) => {
	if (frame.lean === undefined || frame.lean.length === 0) {
		return 1;
	}
	return frame.lean.includes(archetype) ? LEAN_BOOST : LEAN_CONFLICT;
};

const frameWeight = (frame: QuoteFrame, ctx: SelectContext) => {
	const { formality, bluntness } = ctx.voice;
	const register = frame.register === "formal" ? formality : 1 - formality;
	const blunt = {
		blunt: bluntness,
		diplomatic: 1 - bluntness,
		both: Math.max(bluntness, 1 - bluntness),
	}[frame.bluntness ?? "both"];
	const lean = leanFactor(frame, ctx.archetype);
	return floor(register) * floor(blunt) * lean * ctx.freshness(frame.id);
};

type PoolKey = { intent: QuoteIntent; candid: boolean };

const POOL_KEYS: readonly PoolKey[] = QUOTE_INTENTS.flatMap((intent) =>
	[true, false].map((candid) => ({ intent, candid })),
);

const inPool = (key: PoolKey) => (frame: QuoteFrame) =>
	frame.intent === key.intent && frame.candid === key.candid;

const candorWeight = (candid: boolean, ctx: SelectContext) =>
	floor(candid ? ctx.traits.candor : 1 - ctx.traits.candor);

const leadAffinity = (ctx: SelectContext, frames: readonly QuoteFrame[]) => {
	const leads = frames.filter((frame) => frame.part === "lead");
	const total = leads.reduce((sum, frame) => sum + frameWeight(frame, ctx), 0);
	return total / leads.length;
};

// Intent and candor are drawn together, and each pool pulls in proportion to
// how well its leads fit the GM, so a gambler drifts toward the topics where
// gamblers have something to say. The plan drew intent first and candor second;
// drawn apart, the archetype lean showed at 0.14 against the 0.18 it needs.
// The accepted cost is that a GM's candid share follows which pools have
// fitting leads as well as his candor trait.
const pickPoolKey = (ctx: SelectContext, frames: readonly QuoteFrame[]) =>
	pickWeighted(
		ctx.rng,
		POOL_KEYS.map((key) => [key, frames.filter(inPool(key))] as const)
			.filter(([, pool]) => hasLead(pool))
			.map(([key, pool]) => {
				const weight =
					intentWeight(key.intent, ctx) *
					candorWeight(key.candid, ctx) *
					leadAffinity(ctx, pool);
				return [key, weight] as const;
			}),
	);

// Tone follows fixed bands, so two quotes about the same partner never
// disagree.
const toneBand = (relationship: number | undefined): QuoteTone => {
	if (relationship === undefined) {
		return "neutral";
	}
	if (relationship > WARM_ABOVE) {
		return "warm";
	}
	return relationship < COLD_BELOW ? "cold" : "neutral";
};

const pickTone = (ctx: SelectContext, frames: readonly QuoteFrame[]) => {
	if (frames.every((frame) => frame.tone === undefined)) {
		return undefined;
	}
	const ready = TONES.filter((tone) =>
		hasLead(frames.filter((frame) => frame.tone === tone)),
	);
	const band = toneBand(ctx.relationship);
	return ready.includes(band)
		? band
		: (ready.find((t) => t === "neutral") ?? ready[0]);
};

const pickPool = (ctx: SelectContext, frames: readonly QuoteFrame[]) => {
	const tone = pickTone(ctx, frames);
	return frames.filter((frame) => frame.tone === tone);
};

const pickPart = (
	ctx: SelectContext,
	pool: readonly QuoteFrame[],
	part: QuoteFrame["part"],
) =>
	pickWeighted(
		ctx.rng,
		pool
			.filter((frame) => frame.part === part)
			.map((frame) => [frame, frameWeight(frame, ctx)] as const),
	);

const claimedSlots = (frames: readonly QuoteFrame[]) =>
	new Set(
		frames
			.flatMap((frame) => frameSlots().get(frame.id)!)
			.filter((slot) => !REPEATABLE_SLOTS.has(slot)),
	);

const renderedVariants = (frame: QuoteFrame, ctx: SelectContext) =>
	variants(frame.text).map(ctx.render);

const renderedWords = (frame: QuoteFrame, ctx: SelectContext) =>
	Math.max(...renderedVariants(frame, ctx).map(wordCount));

// Openings compare rendered words, so "Our {guys}" and "Our players" match.
export const openingsOf = (
	frame: QuoteFrame,
	ctx: Pick<SelectContext, "render">,
) =>
	variants(frame.text)
		.map(ctx.render)
		.flatMap((text) =>
			(text.match(SENTENCE) ?? []).map((sentence) =>
				sentence
					.trim()
					.toLowerCase()
					.split(/\s+/)
					.slice(0, OPENING_WORDS)
					.join(" "),
			),
		);

// A later part never restates a fact an earlier part named ("at 3-14 ... at
// 3-14"), never takes up the topic again, never opens a sentence or repeats
// a phrase the way an earlier one did, and skips a line another GM said
// recently, because a short tag is the line a reader spots.
const fitsAfter = (earlier: readonly QuoteFrame[], ctx: SelectContext) => {
	const slots = claimedSlots(earlier);
	const openings = new Set(earlier.flatMap((frame) => openingsOf(frame, ctx)));
	const topics = new Set(earlier.flatMap((frame) => frame.topic ?? []));
	return (frame: QuoteFrame) =>
		ctx.freshness(frame.id) >= TAIL_MIN_FRESHNESS &&
		(frame.topic === undefined || !topics.has(frame.topic)) &&
		frameSlots()
			.get(frame.id)!
			.every((slot) => !slots.has(slot)) &&
		openingsOf(frame, ctx).every((opening) => !openings.has(opening)) &&
		earlier.every((other) => !sharesPhrase(frame.id, other.id));
};

const tailOrder = (ctx: SelectContext): QuoteFrame["part"][] => {
	if (ctx.voice.sentenceParts === 1) {
		return [];
	}
	const bodyFirst = ctx.rng() < BODY_FIRST_CHANCE[ctx.voice.sentenceParts];
	return bodyFirst ? ["body", "close"] : ["close", "body"];
};

// A quote is the lead plus at most one more part. A lead that closes the
// topic ("That's about it.") or already runs long stands alone.
const tailsAfter = (
	ctx: SelectContext,
	pool: readonly QuoteFrame[],
	lead: QuoteFrame,
) => {
	const leadWords = renderedWords(lead, ctx);
	if (endsOnTalkTag(lead.text) || leadWords > MAX_PAIRED_LEAD_WORDS) {
		return [];
	}
	const fits = fitsAfter([lead], ctx);
	return pool.filter(
		(frame) =>
			fits(frame) && leadWords + renderedWords(frame, ctx) <= MAX_QUOTE_WORDS,
	);
};

const pickTail = (
	ctx: SelectContext,
	pool: readonly QuoteFrame[],
	lead: QuoteFrame,
): QuoteFrame[] => {
	const tails = tailsAfter(ctx, pool, lead);
	for (const part of tailOrder(ctx)) {
		const next = pickPart(ctx, tails, part);
		if (next !== undefined) {
			return [lead, next];
		}
	}
	return [lead];
};

// A premise correction answers the reporter, so it goes before the GM's own
// account instead of contradicting it ("By Wednesday he was ours. That's not
// what happened.").
const premiseFirst = (frames: readonly QuoteFrame[]) => {
	const isPremise = (frame: QuoteFrame) => PREMISE_CORRECTION.test(frame.text);
	return [...frames.filter(isPremise), ...frames.filter((f) => !isPremise(f))];
};

export const planQuote = (ctx: SelectContext): QuotePlan | undefined => {
	const eligible = inRotation(
		quoteFrames().filter((frame) => isEligible(frame, ctx)),
		ctx.lastOrder,
		ctx.quotesSoFar,
	);
	const key = pickPoolKey(ctx, eligible);
	if (key === undefined) {
		return undefined;
	}
	const pool = pickPool(ctx, eligible.filter(inPool(key)));
	const lead = pickPart(ctx, pool, "lead")!;
	const frames = premiseFirst(pickTail(ctx, pool, lead));
	return { intent: key.intent, candid: key.candid, frames };
};
