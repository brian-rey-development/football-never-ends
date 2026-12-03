import { clamp } from "@fne/kernel";
import type {
	ExecutiveArchetype,
	ExecutiveTraits,
	ExecutiveVoice,
	QuoteOccasion,
} from "../../../../../common/executiveTypes.ts";
import { TICS, type Tic } from "../voice.ts";
import { roundFacts } from "./facts.ts";
import type {
	GenderedKey,
	QuoteFactKey,
	QuoteFrame,
	QuoteIntent,
} from "./frames/schema.ts";
import { expandFrame, lintQuote, type LintIssue } from "./lint.ts";
import { positionFacts, type LeagueGender } from "./positions.ts";
import { expandAlternations } from "./render.ts";
import { phraseKin } from "./phrases.ts";
import { meetsRequirements } from "./requirements.ts";
import { MAX_QUOTE_WORDS, planQuote, type QuotePlan } from "./select.ts";
import { placeTic, type Spot, type TicPart } from "./tics.ts";

type NamedFactKey = Exclude<QuoteFactKey, GenderedKey>;

export type QuoteFacts = Partial<Record<NamedFactKey, string>>;

export type QuoteUsage = {
	gm: Map<number, Map<string, number>>;
	league: Map<string, number>;
	order: Map<string, number>;
	quotes: number;
};

export type QuoteInput = {
	eid: number;
	archetype: ExecutiveArchetype;
	traits: ExecutiveTraits;
	voice: ExecutiveVoice;
	gender: LeagueGender;
	// tradeDeadline is only for a team that made no trade in the deadline
	// window, because its frames may call the deadline quiet. A team that
	// traded gets tradeCompleted instead.
	occasion: QuoteOccasion;
	facts: QuoteFacts;
	relationship?: number;
	// season * 100 + week, so every cooldown below is in these units. A season
	// uses weeks 0 to about 40 and the next one starts 100 units later, so a
	// span of 52 blocks the rest of the season and clears by the next one.
	weekIndex: number;
	rng: () => number;
	usage: QuoteUsage;
};

export type GeneratedQuote = {
	text: string;
	frameIds: string[];
	intent: QuoteIntent;
	// The tic that starts the quote, when one does. The next quote from the same
	// GM never opens with it again.
	openingTic?: string;
};

// In weekIndex units. 52 means a GM says a frame at most once a season, and
// 100 rests a joke until the same week of the next season.
export const GM_FRAME_COOLDOWN_WEEKS = 52;
const LEAGUE_FRAME_COOLDOWN_WEEKS = 1;
const LEAGUE_FRESH_WEEKS = 26;
export const JOKE_COOLDOWN_WEEKS = 100;
export const USAGE_HORIZON_WEEKS = Math.max(
	GM_FRAME_COOLDOWN_WEEKS,
	JOKE_COOLDOWN_WEEKS,
	LEAGUE_FRESH_WEEKS,
);
const MIN_FRESHNESS = 0.05;
export const QUOTE_CHANCE: Record<QuoteOccasion, number> = {
	tradeCompleted: 0.6,
	draftNight: 0.5,
	tradeDeadline: 0.3,
	seasonEnd: 0.8,
	signing: 0.25,
};

const MAX_LINT_RETRIES = 3;
const TIC_PREFIX = "tic.";
const OPENER_PREFIX = "open.";
const TIC_WORD_ALLOWANCE = 2;
const MAX_TICKED_QUOTE_WORDS = MAX_QUOTE_WORDS + TIC_WORD_ALLOWANCE;
const SPECIALISTS: ReadonlySet<string> = new Set(["K", "P"]);
const PLAYER_KEYS: readonly NamedFactKey[] = ["playerName", "playerLastName"];

const GENDERED: Record<LeagueGender, Record<GenderedKey, string>> = {
	male: {
		he: "he",
		He: "He",
		him: "him",
		his: "his",
		His: "His",
		guys: "guys",
	},
	female: {
		he: "she",
		He: "She",
		him: "her",
		his: "her",
		His: "Her",
		guys: "players",
	},
};

type Slots = Partial<Record<QuoteFactKey, string>>;

export const emptyQuoteUsage = (): QuoteUsage => ({
	gm: new Map(),
	league: new Map(),
	order: new Map(),
	quotes: 0,
});

const namedFacts = (facts: QuoteFacts, gender: LeagueGender): QuoteFacts => {
	const derived = {
		...(facts.position === undefined
			? {}
			: positionFacts(facts.position, gender)),
		...(facts.round === undefined ? {} : roundFacts(facts.round)),
		...facts,
	};
	if (!SPECIALISTS.has(facts.position ?? "")) {
		return derived;
	}
	const { positionRoom: _room, ...rest } = derived;
	return rest;
};

export const lintFactValues = (
	facts: QuoteFacts,
	gender: LeagueGender,
): readonly string[] =>
	Object.values(namedFacts(facts, gender)).filter(
		(value): value is string => value !== undefined,
	);

export const slotValues = (facts: QuoteFacts, gender: LeagueGender): Slots => {
	const named = namedFacts(facts, gender);
	const hasPlayer = PLAYER_KEYS.some((key) => named[key] !== undefined);
	const { guys } = GENDERED[gender];
	return { ...named, ...(hasPlayer ? GENDERED[gender] : { guys }) };
};

export const onCooldown = (
	last: number | undefined,
	week: number,
	span: number,
) => last !== undefined && week - last < span;

const gmUsage = (input: QuoteInput) =>
	input.usage.gm.get(input.eid) ?? new Map<string, number>();

const isFrameFree = (input: QuoteInput) => {
	const mine = gmUsage(input);
	const week = input.weekIndex;
	return (frame: QuoteFrame) => {
		const leagueSpan = frame.joke
			? JOKE_COOLDOWN_WEEKS
			: LEAGUE_FRAME_COOLDOWN_WEEKS;
		return (
			!onCooldown(mine.get(frame.id), week, GM_FRAME_COOLDOWN_WEEKS) &&
			!onCooldown(input.usage.league.get(frame.id), week, leagueSpan)
		);
	};
};

const frameFreshness = (input: QuoteInput, id: string) => {
	const last = input.usage.league.get(id);
	if (last === undefined) {
		return 1;
	}
	const age = (input.weekIndex - last) / LEAGUE_FRESH_WEEKS;
	return clamp(age, MIN_FRESHNESS, 1);
};

// A line another GM said recently still qualifies after the league cooldown,
// but it fades back in over a few weeks, and so does every frame that shares
// a 4-gram with it, so the league rotates through its pools instead of
// repeating a favorite line or phrase.
const leagueFreshness = (input: QuoteInput) => (id: string) =>
	[...phraseKin(id)].reduce(
		(lowest, kin) => Math.min(lowest, frameFreshness(input, kin)),
		frameFreshness(input, id),
	);

const lastOpener = (input: QuoteInput) =>
	[...gmUsage(input).keys()]
		.find((key) => key.startsWith(OPENER_PREFIX))
		?.slice(OPENER_PREFIX.length);

// Only the GM's latest quote is remembered, under a key no frame can have, so
// the stored usage needs no new field.
const recordOpener = (
	mine: Map<string, number>,
	input: QuoteInput,
	id?: string,
) => {
	for (const key of mine.keys()) {
		if (key.startsWith(OPENER_PREFIX)) {
			mine.delete(key);
		}
	}
	if (id !== undefined) {
		mine.set(OPENER_PREFIX + id, input.weekIndex);
	}
};

const recordUsage = (input: QuoteInput, quote: GeneratedQuote) => {
	const { usage } = input;
	const mine = gmUsage(input);
	recordOpener(mine, input, quote.openingTic);
	for (const id of quote.frameIds) {
		mine.set(id, input.weekIndex);
		if (!id.startsWith(TIC_PREFIX)) {
			usage.league.set(id, input.weekIndex);
			usage.order.set(id, usage.quotes);
		}
	}
	usage.gm.set(input.eid, mine);
	usage.quotes += 1;
};

type Draft = { parts: TicPart[]; ids: string[]; opener?: string };

type Attempt = { quote: GeneratedQuote } | { culprit: string };

const fill = (template: string, slots: Slots) =>
	expandFrame(template, (options) => options[0]!, slots);

const SECOND_TIC_CHANCE = 0.3;

const shuffledTics = (input: QuoteInput): Tic[] =>
	TICS.filter((tic) => input.voice.tics.includes(tic.id))
		.map((tic) => [tic, input.rng()] as const)
		.sort(([, a], [, b]) => a - b)
		.map(([tic]) => tic);

type TicContext = {
	input: QuoteInput;
	candid: boolean;
	accept: (text: string) => boolean;
	openedLast: string | undefined;
};

type Ticked = { draft: Draft; spot: Spot; id: string };

const tryTic = (draft: Draft, tic: Tic, ctx: TicContext, taken: Spot[]) => {
	const { input, candid, accept, openedLast } = ctx;
	const placed = placeTic(
		tic,
		draft.parts,
		candid,
		input.rng,
		taken,
		accept,
		openedLast === tic.id,
	);
	if (placed === undefined) {
		return undefined;
	}
	const opener = placed.opens ? tic.id : draft.opener;
	const next: Draft = {
		parts: placed.parts,
		ids: [...draft.ids, TIC_PREFIX + tic.id],
		...(opener === undefined ? {} : { opener }),
	};
	return { draft: next, spot: placed.spot, id: tic.id };
};

// Every tic the GM owns gets its turn before the quote goes out bare.
const addTic = (
	draft: Draft,
	ctx: TicContext,
	taken: Spot[] = [],
	usedIds: readonly string[] = [],
): Ticked | undefined => {
	for (const tic of shuffledTics(ctx.input)) {
		const ticked = usedIds.includes(tic.id)
			? undefined
			: tryTic(draft, tic, ctx, taken);
		if (ticked !== undefined) {
			return ticked;
		}
	}
	return undefined;
};

// A GM's habit shows in most answers. A second habit can join it, but the
// same word twice in one short quote reads as a loop, not a person.
const withTics = (draft: Draft, ctx: TicContext) => {
	if (ctx.input.rng() >= ctx.input.voice.ticRate) {
		return undefined;
	}
	const first = addTic(draft, ctx);
	if (first === undefined || ctx.input.rng() >= SECOND_TIC_CHANCE) {
		return first?.draft;
	}
	const second = addTic(first.draft, ctx, [first.spot], [first.id]);
	return second?.draft ?? first.draft;
};

const drafts = (
	plan: QuotePlan,
	input: QuoteInput,
	accept: (text: string) => boolean,
): Draft[] => {
	const base: Draft = {
		parts: plan.frames.map((frame) => ({
			text: expandAlternations(frame.text, input.rng),
			...(frame.topic === undefined ? {} : { topic: frame.topic }),
		})),
		ids: plan.frames.map((frame) => frame.id),
	};
	const ticked = withTics(base, {
		input,
		candid: plan.candid,
		accept,
		openedLast: lastOpener(input),
	});
	return [ticked, base].filter((draft): draft is Draft => draft !== undefined);
};

const textOf = (draft: Draft, slots: Slots) =>
	draft.parts.map((part) => fill(part.text, slots)).join(" ");

const partIssues = (part: string, slots: Slots, values: readonly string[]) =>
	lintQuote(fill(part, slots), values).filter(
		(issue: LintIssue) => issue !== "noFact",
	);

const culpritOf = (
	plan: QuotePlan,
	base: Draft,
	slots: Slots,
	values: readonly string[],
) => {
	const index = base.parts.findIndex(
		(part) => partIssues(part.text, slots, values).length > 0,
	);
	return plan.frames[index < 0 ? plan.frames.length - 1 : index]!.id;
};

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean).length;

// Two tics can add a few words to a quote the selector sized to the limit.
const isClean = (draft: Draft, slots: Slots, values: readonly string[]) => {
	const text = textOf(draft, slots);
	return (
		lintQuote(text, values).length === 0 &&
		(draft.parts.length === 1 || wordsOf(text) <= MAX_TICKED_QUOTE_WORDS)
	);
};

const attempt = (plan: QuotePlan, input: QuoteInput, slots: Slots): Attempt => {
	const values = lintFactValues(input.facts, input.gender);
	const candidates = drafts(
		plan,
		input,
		(part) => partIssues(part, slots, values).length === 0,
	);
	const clean = candidates.find((draft) => isClean(draft, slots, values));
	if (clean === undefined) {
		return { culprit: culpritOf(plan, candidates.at(-1)!, slots, values) };
	}
	const text = textOf(clean, slots);
	return {
		quote: {
			text,
			frameIds: clean.ids,
			intent: plan.intent,
			...(clean.opener === undefined ? {} : { openingTic: clean.opener }),
		},
	};
};

const selectContext = (
	input: QuoteInput,
	slots: Slots,
	excluded: ReadonlySet<string>,
) => ({
	...input,
	slotKeys: new Set(Object.keys(slots)),
	aftermath: input.facts.aftermath !== undefined,
	meets: meetsRequirements(namedFacts(input.facts, input.gender)),
	isFree: isFrameFree(input),
	lastOrder: (id: string) => input.usage.order.get(id),
	quotesSoFar: input.usage.quotes,
	freshness: leagueFreshness(input),
	excluded,
	render: (text: string) => fill(text, slots),
});

type Round = GeneratedQuote | "retry" | "none";

const round = (
	input: QuoteInput,
	slots: Slots,
	excluded: Set<string>,
): Round => {
	const plan = planQuote(selectContext(input, slots, excluded));
	if (plan === undefined) {
		return "none";
	}
	const result = attempt(plan, input, slots);
	if ("quote" in result) {
		return result.quote;
	}
	excluded.add(result.culprit);
	return "retry";
};

export const generateQuote = (
	input: QuoteInput,
): GeneratedQuote | undefined => {
	if (input.rng() >= QUOTE_CHANCE[input.occasion]) {
		return undefined;
	}
	const slots = slotValues(input.facts, input.gender);
	const excluded = new Set<string>();
	for (let retry = 0; retry <= MAX_LINT_RETRIES; retry++) {
		const result = round(input, slots, excluded);
		if (result === "none") {
			return undefined;
		}
		if (result !== "retry") {
			recordUsage(input, result);
			return result;
		}
	}
	return undefined;
};
