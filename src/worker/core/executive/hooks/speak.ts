import type {
	GmExecutive,
	ExecutiveMemory,
	ExecutiveQuote,
	QuoteOccasion,
} from "../../../../common/executiveTypes.ts";
import { isGm } from "../kernel/roles.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import {
	currentIntensity,
	relationship,
	type MemoryClock,
} from "../kernel/memory.ts";
import { aftermathFacts } from "./facts.ts";
import {
	generateQuote,
	type GeneratedQuote,
	type QuoteFacts,
	type QuoteInput,
	type QuoteUsage,
} from "../text/quotes/generate.ts";
import { eventRng } from "../kernel/rng.ts";
import { serialized } from "./safely.ts";
import { loadQuoteUsage, saveQuoteUsage } from "./quoteUsage.ts";
import { updateExecutive } from "../kernel/store.ts";
import { weekIndexOf } from "./week.ts";

// Part of every quote's seed, so never reorder or renumber
export const OCCASION_CODE: Record<QuoteOccasion, number> = {
	tradeCompleted: 1,
	draftNight: 2,
	tradeDeadline: 3,
	seasonEnd: 4,
	signing: 5,
};

export const MAX_STORED_QUOTES = 40;
const AFTERMATH_MIN_INTENSITY = 0.2;

export type SpeakInput = {
	eid: number;
	occasion: QuoteOccasion;
	facts: QuoteFacts;
	salt: readonly number[];
	week: number;
	eventEid?: number;
	// The GM talks to the user, so his memories of the user set the tone
	toward?: "user";
};

type Aftermath = { memory: ExecutiveMemory; facts: QuoteFacts };

const pendingInjury = (gm: GmExecutive, now: MemoryClock) =>
	gm.memories.find(
		(m) =>
			m.kind === "injuredAfterTrade" &&
			m.quoted === undefined &&
			m.aftermath !== undefined &&
			currentIntensity(m, now) >= AFTERMATH_MIN_INTENSITY,
	);

const aftermathOf = async (
	gm: GmExecutive,
	now: MemoryClock,
): Promise<Aftermath | undefined> => {
	const memory = pendingInjury(gm, now);
	const pid = memory?.pids[0];
	const p = pid === undefined ? undefined : await idb.cache.players.get(pid);
	if (memory === undefined || p === undefined) {
		return undefined;
	}
	const facts = aftermathFacts({
		playerName: `${p.firstName} ${p.lastName}`,
		lastName: p.lastName,
		phrase: memory.aftermath!,
	});
	return { memory, facts };
};

const streamOf = (input: SpeakInput) =>
	eventRng(g.get("scoutingSeed"), [
		input.eid,
		OCCASION_CODE[input.occasion],
		...input.salt,
	]);

const keep = (quotes: readonly ExecutiveQuote[], quote: ExecutiveQuote) =>
	[...quotes, quote].slice(-MAX_STORED_QUOTES);

const markQuoted = (memory: ExecutiveMemory): ExecutiveMemory => ({
	...memory,
	quoted: true,
});

const withQuote =
	(quote: ExecutiveQuote, spent: ExecutiveMemory | undefined) =>
	(gm: GmExecutive): GmExecutive => ({
		...gm,
		quotes: keep(gm.quotes, quote),
		memories: gm.memories.map((m) => (m === spent ? markQuoted(m) : m)),
	});

const quoteInput = (
	gm: GmExecutive,
	input: SpeakInput,
	facts: QuoteFacts,
	usage: QuoteUsage,
): QuoteInput => {
	const now = { season: g.get("season"), week: input.week };
	return {
		eid: gm.eid,
		archetype: gm.archetype,
		traits: gm.traits,
		voice: gm.voice,
		gender: g.get("gender"),
		occasion: input.occasion,
		facts,
		...(input.toward === "user"
			? { relationship: relationship(gm.memories, now) }
			: {}),
		weekIndex: weekIndexOf(now.season, now.week),
		rng: streamOf(input),
		usage,
	};
};

const storedQuote = (
	input: SpeakInput,
	generated: GeneratedQuote,
): ExecutiveQuote => ({
	season: g.get("season"),
	week: input.week,
	occasion: input.occasion,
	text: generated.text,
	frameIds: generated.frameIds,
	...(input.eventEid === undefined ? {} : { eventEid: input.eventEid }),
});

const run = async (input: SpeakInput) => {
	const gm = await idb.cache.executives.get(input.eid);
	if (gm === undefined || !isGm(gm)) {
		return undefined;
	}
	const now = { season: g.get("season"), week: input.week };
	const aftermath = await aftermathOf(gm, now);
	const usage = await loadQuoteUsage();
	const request = quoteInput(gm, input, aftermath?.facts ?? input.facts, usage);
	const generated = generateQuote(request);
	if (generated === undefined) {
		return undefined;
	}
	const quote = storedQuote(input, generated);
	const addQuote = withQuote(quote, aftermath?.memory);
	await updateExecutive(gm.eid, (person) =>
		isGm(person) ? addQuote(person) : undefined,
	);
	await saveQuoteUsage(usage, request.weekIndex);
	return quote;
};

export const speak = (input: SpeakInput): Promise<ExecutiveQuote | undefined> =>
	serialized(() => run(input));
