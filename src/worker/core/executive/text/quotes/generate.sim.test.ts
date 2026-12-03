import { makeSeededRandom } from "@fne/kernel";
import {
	afterEach,
	assert,
	beforeAll,
	describe,
	expect,
	test,
	vi,
} from "vitest";
import type {
	ExecutiveArchetype,
	ExecutiveVoice,
	QuoteOccasion,
} from "../../../../../common/executiveTypes.ts";
import { NEUTRAL_TRAITS } from "../../kernel/traits.ts";
import { TICS } from "../voice.ts";
import { GENDERED_KEYS, QUOTE_FRAMES, type QuoteFrame } from "./frames.ts";
import {
	GM_FRAME_COOLDOWN_WEEKS,
	JOKE_COOLDOWN_WEEKS,
	QUOTE_CHANCE,
	slotValues,
	emptyQuoteUsage,
	generateQuote,
	lintFactValues,
	type QuoteFacts,
	type QuoteInput,
	type QuoteUsage,
} from "./generate.ts";
import { loadQuoteCorpus } from "./corpus.ts";
import { expandFrame } from "./lint.ts";
import { ROUND_SLOT } from "../../testing/roundTalk.fixture.ts";
import { openingsOf } from "./select.ts";
import type { LeagueGender } from "./positions.ts";
import { SAMPLING_TIMEOUT_MS } from "../../../../../test/timeouts.ts";

beforeAll(loadQuoteCorpus);

const SEED = 4242;
const SEASON = 2027;
const WEEK_INDEX = SEASON * 100;
const SHARE_QUOTES = 2000;
const MAX_TRIES_PER_QUOTE = 60;
const SLOT_TRIES = 200;
const COOLDOWN_QUOTES = 40;
const SHARED_WEEKS = 30;
const SIGNATURE_QUOTES = 500;
const MIN_SIGNATURE_SHARE = 0.95;
const TIC_RATE = 0.6;
const MIN_TICKED_SHARE = 0.45;
const MIN_COLD_SHARE_HOSTILE = 0.6;
const MAX_COLD_SHARE_FRIENDLY = 0.1;
const MIN_LEAN_RATIO = 2;
const MIN_BLUNT_GAP = 0.4;
const MIN_GUARDED_GAP = 0.5;
const MIN_DEFINED_COOLDOWN_QUOTES = 15;
const TIC_VARIETY_TRIES = 300;
const SEASON_GAP = 100;
const MIN_VARIETY_QUOTES = 60;
const MAX_OPENING_SHARE = 0.4;

const BAND_QUOTES = 60;
const JOKE_WEEKS = 150;
const MULTI_GMS = [1, 2, 3, 4];
const MAX_CONFLICT_SHARE = 0.2;
const FRAME_BY_ID = new Map(QUOTE_FRAMES.map((frame) => [frame.id, frame]));

const TRADE_FACTS: QuoteFacts = {
	playerName: "Dayo Okafor",
	playerLastName: "Okafor",
	playerAge: "26",
	position: "LB",
	record: "6-3",
	recordLastSeason: "9-8",
	round: "third",
	pickSeason: "2028",
	partnerRegion: "Seattle",
	partnerGmFirst: "Marcus",
	partnerGmLast: "Vance",
	priorDeals: "two",
	teamRegion: "Denver",
};

const DRAFT_FACTS: QuoteFacts = {
	playerName: "Dayo Okafor",
	playerLastName: "Okafor",
	playerAge: "21",
	position: "CB",
	round: "second",
	pickNumber: "41",
	pickSeason: "2027",
	recordLastSeason: "9-8",
	teamRegion: "Denver",
};

const REPEAT_WORDS = 5;
const MAX_TWO_PART_WORDS = 62;
const MAX_SENTENCE_WORDS = 35;
const LONG_LEAD_WORDS = 30;
const COLD_PARTNER = -0.6;

const SEASON_FACTS: QuoteFacts = {
	record: "4-13",
	recordLastSeason: "9-8",
	teamRegion: "Denver",
};

const FACTS_BY_OCCASION = {
	tradeCompleted: TRADE_FACTS,
	draftNight: DRAFT_FACTS,
	seasonEnd: SEASON_FACTS,
} as const;

const VOICE: ExecutiveVoice = {
	sentenceParts: 3,
	formality: 0.5,
	bluntness: 0.5,
	tics: ["bottomLine"],
	ticRate: 0.5,
};

const baseInput = (overrides: Partial<QuoteInput> = {}): QuoteInput => ({
	eid: 1,
	archetype: "opportunist",
	traits: NEUTRAL_TRAITS,
	voice: VOICE,
	gender: "male",
	occasion: "tradeCompleted",
	facts: TRADE_FACTS,
	weekIndex: WEEK_INDEX,
	rng: makeSeededRandom(SEED),
	usage: emptyQuoteUsage(),
	...overrides,
});

type Quote = NonNullable<ReturnType<typeof generateQuote>>;

const framesOf = (quote: Quote): QuoteFrame[] =>
	quote.frameIds.flatMap((id) => FRAME_BY_ID.get(id) ?? []);

// Shares use a fresh usage per quote and count only defined results (R6), so
// cooldowns and the chance roll cannot confound them.
const collect = (
	overrides: Partial<QuoteInput>,
	count: number,
	keep: (quote: Quote) => boolean = () => true,
): Quote[] => {
	const rng = makeSeededRandom(SEED);
	const quotes: Quote[] = [];
	for (
		let i = 0;
		i < count * MAX_TRIES_PER_QUOTE && quotes.length < count;
		i++
	) {
		const quote = generateQuote(
			baseInput({ ...overrides, rng, usage: emptyQuoteUsage() }),
		);
		if (quote !== undefined && keep(quote)) {
			quotes.push(quote);
		}
	}
	assert.strictEqual(quotes.length, count);
	return quotes;
};

const frameShare = (
	quotes: readonly Quote[],
	matches: (frame: QuoteFrame) => boolean,
) => {
	const frames = quotes.flatMap(framesOf);
	return frames.filter(matches).length / frames.length;
};

const SENTENCE_START = String.raw`(?:^|[.!]\s+)`;

const ticUses = (text: string, ticText: string) =>
	(text.match(new RegExp(`${SENTENCE_START}${ticText},`, "g"))?.length ?? 0) +
	(text.match(new RegExp(`, ${ticText.toLowerCase()}, `, "g"))?.length ?? 0) +
	(text.match(new RegExp(String.raw`, ${ticText.toLowerCase()}\.`, "g"))
		?.length ?? 0);

const ticIds = (quote: Quote) =>
	quote.frameIds.filter((id) => id.startsWith("tic.")).map((id) => id.slice(4));

const sentencesOf = (text: string) => text.split(/(?<=[!.?])\s+/);

const ticCounts = (quotes: readonly Quote[]) =>
	new Map(
		TICS.map((tic) => [
			tic.id,
			quotes.reduce((sum, quote) => sum + ticUses(quote.text, tic.text), 0),
		]),
	);

const words = (text: string) =>
	text
		.toLowerCase()
		.replace(/[^\d 'a-z-]/g, " ")
		.split(/\s+/)
		.filter(Boolean);

afterEach(() => {
	vi.restoreAllMocks();
});

describe("generateQuote", () => {
	test("missing facts never leave a slot", () => {
		const occasions = Object.keys(QUOTE_CHANCE) as QuoteOccasion[];
		const rng = makeSeededRandom(SEED);
		for (const occasion of occasions) {
			for (let i = 0; i < SLOT_TRIES; i++) {
				const quote = generateQuote(
					baseInput({ occasion, facts: { position: "WR" }, rng }),
				);
				assert.isTrue(quote === undefined || !quote.text.includes("{"));
			}
		}
	});

	test("returns undefined when nothing qualifies", () => {
		const rng = makeSeededRandom(SEED);
		for (const occasion of Object.keys(QUOTE_CHANCE) as QuoteOccasion[]) {
			for (let i = 0; i < SLOT_TRIES; i++) {
				assert.isUndefined(
					generateQuote(baseInput({ occasion, facts: {}, rng })),
				);
			}
		}
	});

	test("no frame repeats for a GM within the cooldown", () => {
		const tradeLeads = QUOTE_FRAMES.filter(
			(frame) =>
				frame.occasions.includes("tradeCompleted") &&
				frame.part === "lead" &&
				frame.intent !== "aftermath",
		);
		assert.isAbove(tradeLeads.length, COOLDOWN_QUOTES);
		assert.isAbove(GM_FRAME_COOLDOWN_WEEKS, COOLDOWN_QUOTES);
		const usage = emptyQuoteUsage();
		const rng = makeSeededRandom(SEED);
		const seen = new Set<string>();
		let defined = 0;
		for (let week = 0; week < COOLDOWN_QUOTES; week++) {
			const quote = generateQuote(
				baseInput({ weekIndex: WEEK_INDEX + week, rng, usage }),
			);
			for (const id of quote === undefined
				? []
				: framesOf(quote).map((f) => f.id)) {
				assert.isFalse(seen.has(id), id);
				seen.add(id);
			}
			defined += quote === undefined ? 0 : 1;
		}
		assert.isAtLeast(defined, MIN_DEFINED_COOLDOWN_QUOTES);
	});

	test("no frame repeats for any of several GMs, and the usage is deterministic", () => {
		const run = () => {
			const usage = emptyQuoteUsage();
			const rngs = MULTI_GMS.map((eid) => makeSeededRandom(SEED + eid));
			const seen = MULTI_GMS.map(() => new Set<string>());
			for (let week = 0; week < COOLDOWN_QUOTES; week++) {
				MULTI_GMS.forEach((eid, i) => {
					const quote = generateQuote(
						baseInput({
							eid,
							weekIndex: WEEK_INDEX + week,
							rng: rngs[i]!,
							usage,
						}),
					);
					for (const frame of quote === undefined ? [] : framesOf(quote)) {
						assert.isFalse(seen[i]!.has(frame.id), `${eid} ${frame.id}`);
						seen[i]!.add(frame.id);
					}
				});
			}
			return usage;
		};
		const first = run();
		assert.isAbove(first.quotes, 0);
		assert.deepEqual(run(), first);
	});

	test("two GMs never share a frame in the same week", () => {
		const usage = emptyQuoteUsage();
		const rng = makeSeededRandom(SEED);
		for (let week = 0; week < SHARED_WEEKS; week++) {
			const weekIndex = WEEK_INDEX + week;
			const [a, b] = [1, 2].map((eid) =>
				generateQuote(baseInput({ eid, weekIndex, rng, usage })),
			);
			const idsA = new Set(a === undefined ? [] : framesOf(a).map((f) => f.id));
			for (const frame of b === undefined ? [] : framesOf(b)) {
				assert.isFalse(idsA.has(frame.id), frame.id);
			}
		}
	});

	test(
		"relationship colors partner talk",
		() => {
			const isPartner = (quote: Quote) => quote.intent === "aboutPartner";
			const coldShare = (relationship: number) =>
				frameShare(
					collect({ relationship }, SHARE_QUOTES, isPartner),
					(frame) => frame.tone === "cold",
				);
			assert.isAbove(coldShare(-0.9), MIN_COLD_SHARE_HOSTILE);
			assert.isBelow(coldShare(0.9), MAX_COLD_SHARE_FRIENDLY);
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"partner tone follows fixed relationship bands",
		() => {
			const isPartner = (quote: Quote) => quote.intent === "aboutPartner";
			const tones = (relationship: number | undefined) =>
				new Set(
					collect(
						relationship === undefined ? {} : { relationship },
						BAND_QUOTES,
						isPartner,
					)
						.flatMap(framesOf)
						.map((frame) => frame.tone),
				);
			assert.deepEqual([...tones(-0.59)], ["cold"]);
			assert.deepEqual([...tones(-0.4)], ["neutral"]);
			assert.deepEqual([...tones(0)], ["neutral"]);
			assert.deepEqual([...tones(undefined)], ["neutral"]);
			assert.deepEqual([...tones(0.31)], ["warm"]);
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"frames leaning to another archetype fade",
		() => {
			const conflictShare = (archetype: ExecutiveArchetype) =>
				frameShare(
					collect({ archetype }, SHARE_QUOTES),
					(frame) =>
						(frame.lean ?? []).length > 0 &&
						!(frame.lean ?? []).includes(archetype),
				);
			assert.isBelow(conflictShare("gambler"), MAX_CONFLICT_SHARE);
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"archetype vocabulary shows",
		() => {
			const gamblerShare = (archetype: ExecutiveArchetype) =>
				frameShare(collect({ archetype }, SHARE_QUOTES), (frame) =>
					(frame.lean ?? []).includes("gambler"),
				);
			assert.isAtLeast(
				gamblerShare("gambler"),
				MIN_LEAN_RATIO * gamblerShare("draftBuilder"),
			);
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"bluntness shows",
		() => {
			const bluntShare = (bluntness: number) =>
				frameShare(
					collect({ voice: { ...VOICE, bluntness } }, SHARE_QUOTES),
					(frame) => frame.bluntness === "blunt",
				);
			assert.isAtLeast(bluntShare(0.9) - bluntShare(0.1), MIN_BLUNT_GAP);
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"low candor GMs disguise more often",
		() => {
			const guardedShare = (candor: number) =>
				frameShare(
					collect({ traits: { ...NEUTRAL_TRAITS, candor } }, SHARE_QUOTES),
					(frame) => !frame.candid,
				);
			assert.isAtLeast(guardedShare(0.1) - guardedShare(0.9), MIN_GUARDED_GAP);
		},
		SAMPLING_TIMEOUT_MS,
	);

	test("deterministic and Math.random free", () => {
		const spy = vi.spyOn(Math, "random");
		const run = () => {
			const usage = emptyQuoteUsage();
			const rng = makeSeededRandom(SEED);
			return Array.from({ length: COOLDOWN_QUOTES }, (_, week) =>
				generateQuote(baseInput({ weekIndex: WEEK_INDEX + week, rng, usage })),
			);
		};
		assert.deepEqual(run(), run());
		expect(spy).not.toHaveBeenCalled();
	});

	test("a joke frame sits out a full season league-wide", () => {
		const usage = emptyQuoteUsage();
		const rng = makeSeededRandom(SEED);
		const jokes = new Map<string, number>();
		for (let week = 0; week < JOKE_WEEKS; week++) {
			const weekIndex = WEEK_INDEX + week;
			for (const eid of [1, 2, 3]) {
				const quote = generateQuote(
					baseInput({
						eid,
						weekIndex,
						rng,
						usage,
						occasion: "draftNight",
						facts: DRAFT_FACTS,
					}),
				);
				for (const frame of quote === undefined ? [] : framesOf(quote)) {
					if (frame.joke === true) {
						const last = jokes.get(frame.id);
						assert.isTrue(
							last === undefined || weekIndex - last >= JOKE_COOLDOWN_WEEKS,
							frame.id,
						);
						jokes.set(frame.id, weekIndex);
					}
				}
			}
		}
		assert.isAbove(jokes.size, 0);
	});

	test("records frame usage for the GM and the league", () => {
		const usage = emptyQuoteUsage();
		const quote = collectFirst(usage);
		for (const frame of framesOf(quote)) {
			assert.strictEqual(usage.gm.get(1)?.get(frame.id), WEEK_INDEX);
			assert.strictEqual(usage.league.get(frame.id), WEEK_INDEX);
		}
	});
});

const collectFirst = (usage: QuoteUsage): Quote => {
	const rng = makeSeededRandom(SEED);
	for (let i = 0; i < MAX_TRIES_PER_QUOTE; i++) {
		const quote = generateQuote(baseInput({ rng, usage }));
		if (quote !== undefined) {
			return quote;
		}
	}
	throw new Error("No quote generated");
};

describe("voice", () => {
	test(
		"signature tics dominate",
		() => {
			const signatures: string[][] = [["bottomLine"], ["youKnow", "frankly"]];
			const tallies = signatures.map((tics) =>
				ticCounts(collect({ voice: { ...VOICE, tics } }, SIGNATURE_QUOTES)),
			);
			tallies.forEach((counts, i) => {
				const own = signatures[i]!.reduce(
					(sum, id) => sum + counts.get(id)!,
					0,
				);
				const total = [...counts.values()].reduce((sum, n) => sum + n, 0);
				assert.isAbove(own, 0);
				assert.isAtLeast(own / total, MIN_SIGNATURE_SHARE);
			});
			const usedBy = tallies.map(
				(counts) =>
					new Set([...counts].filter(([, n]) => n > 0).map(([id]) => id)),
			);
			const shared = [...usedBy[0]!].filter((id) => usedBy[1]!.has(id));
			assert.deepEqual(shared, []);
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"a GM's tic shows in most quotes and at most twice",
		() => {
			const voice = {
				...VOICE,
				tics: ["youKnow", "frankly"],
				ticRate: TIC_RATE,
			};
			const quotes = collect({ voice }, SIGNATURE_QUOTES);
			const ticked = quotes.filter((quote) => ticIds(quote).length > 0);
			assert.isAtLeast(ticked.length / quotes.length, MIN_TICKED_SHARE);
			for (const quote of quotes) {
				assert.isAtMost(ticIds(quote).length, 2);
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"a tic opens a minority of quotes, never two in a row, and also goes mid or last",
		() => {
			const voice = { ...VOICE, tics: ["inFairness"], ticRate: 1 };
			const usage = emptyQuoteUsage();
			const rng = makeSeededRandom(SEED);
			const quotes: Quote[] = [];
			for (let i = 0; i < TIC_VARIETY_TRIES; i++) {
				const weekIndex = WEEK_INDEX + i * SEASON_GAP;
				const quote = generateQuote(
					baseInput({ voice, weekIndex, rng, usage }),
				);
				if (quote !== undefined) {
					quotes.push(quote);
				}
			}
			const opens = (quote: Quote) => quote.openingTic === "inFairness";
			assert.isAtLeast(quotes.length, MIN_VARIETY_QUOTES);
			quotes.slice(1).forEach((quote, i) => {
				assert.isFalse(opens(quote) && opens(quotes[i]!), quote.text);
			});
			const opening = quotes.filter((quote) =>
				/^In fairness, /.test(quote.text),
			);
			assert.isBelow(opening.length / quotes.length, MAX_OPENING_SHARE);
			assert.isTrue(quotes.some((q) => / in fairness\.(?: |$)/.test(q.text)));
			assert.isTrue(quotes.some((q) => /, in fairness, /.test(q.text)));
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"one quote never repeats the same tic",
		() => {
			const voice = { ...VOICE, tics: ["youKnow"], ticRate: 1 };
			for (const quote of collect({ voice }, SHARE_QUOTES)) {
				assert.isAtMost(ticIds(quote).length, 1, quote.text);
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"candor tics stay out of guarded lines",
		() => {
			const voice = { ...VOICE, tics: ["frankly", "truthIs"], ticRate: 1 };
			const guarded = collect(
				{ voice, traits: { ...NEUTRAL_TRAITS, candor: 0 } },
				SHARE_QUOTES,
			).filter((quote) => !framesOf(quote)[0]!.candid);
			assert.isNotEmpty(guarded);
			for (const quote of guarded) {
				assert.deepEqual(ticIds(quote), [], quote.text);
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"a conclusion tic only starts the last sentence of a longer answer",
		() => {
			const voice = { ...VOICE, tics: ["bottomLine"], ticRate: 1 };
			const ticked = collect({ voice }, SHARE_QUOTES).filter((quote) =>
				ticIds(quote).includes("bottomLine"),
			);
			assert.isNotEmpty(ticked);
			for (const quote of ticked) {
				const sentences = sentencesOf(quote.text);
				assert.isAtLeast(sentences.length, 2, quote.text);
				assert.match(sentences.at(-1)!, /^Bottom line, /, quote.text);
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"a mid tic follows the joint after a comma",
		() => {
			const voice = { ...VOICE, tics: ["obviously"], ticRate: 1 };
			const quotes = collect({ voice }, SHARE_QUOTES);
			const mid = quotes.filter((quote) =>
				/, (?:and|but|so|because|which), obviously, /.test(quote.text),
			);
			assert.isNotEmpty(mid);
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"no tic lands on a concession or on blame",
		() => {
			const voice = { ...VOICE, tics: ["obviously", "youKnow"], ticRate: 1 };
			const concession = /\b(?:on me|my fault|me first|belongs to|blame)\b/i;
			const occasions = ["seasonEnd", "draftNight"] as const;
			for (const occasion of occasions) {
				const facts = occasion === "seasonEnd" ? SEASON_FACTS : DRAFT_FACTS;
				for (const quote of collect({ voice, occasion, facts }, SHARE_QUOTES)) {
					for (const sentence of sentencesOf(quote.text)) {
						const ticked =
							/^(?:Obviously|You know),|, (?:obviously|you know), /.test(
								sentence,
							);
						assert.isFalse(ticked && concession.test(sentence), sentence);
					}
				}
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"no tic lands on a frame that already opens with a discourse marker",
		() => {
			const markers =
				/^(?:yeah|look|well|so|now|honestly|listen|no|again|okay|sure|and|but)\b/i;
			const tics = TICS.map((tic) => tic.text).join("|");
			const ticThenMarker = new RegExp(
				String.raw`${SENTENCE_START}(?:${tics}), (\S+)`,
				"g",
			);
			const voice = { ...VOICE, tics: ["well", "bottomLine"], ticRate: 0.5 };
			for (const quote of collect({ voice }, SHARE_QUOTES)) {
				for (const match of quote.text.matchAll(ticThenMarker)) {
					assert.notMatch(match[1]!, markers, quote.text);
				}
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"no sentence repeats an earlier sentence's first five words",
		() => {
			const quotes = (
				["tradeCompleted", "draftNight", "seasonEnd"] as const
			).flatMap((occasion) =>
				collect({ occasion, facts: FACTS_BY_OCCASION[occasion] }, SHARE_QUOTES),
			);
			for (const quote of quotes) {
				const openings = (quote.text.match(/[^!.?]+[!.?]?/g) ?? [])
					.map((sentence) => words(sentence).slice(0, REPEAT_WORDS).join(" "))
					.filter((opening) => opening.split(" ").length === REPEAT_WORDS);
				assert.strictEqual(new Set(openings).size, openings.length, quote.text);
			}
		},
		SAMPLING_TIMEOUT_MS,
	);
});

const CAPITAL_HIS_TRIES = 20_000;

const firstWithCapitalHis = () => {
	const rng = makeSeededRandom(SEED);
	const hasCapitalHis = (quote: Quote) =>
		framesOf(quote).some((frame) => frame.text.includes("{His}"));
	for (let i = 0; i < CAPITAL_HIS_TRIES; i++) {
		const quote = generateQuote(
			baseInput({
				gender: "female",
				occasion: "draftNight",
				facts: DRAFT_FACTS,
				rng,
				usage: emptyQuoteUsage(),
			}),
		);
		if (quote !== undefined && hasCapitalHis(quote)) {
			return quote;
		}
	}
	return undefined;
};

const herBeforeNextWord = (quote: Quote) => {
	const frame = framesOf(quote).find((f) => f.text.includes("{His}"))!;
	const next = /{His} (\w+)/.exec(frame.text)?.[1] ?? "";
	return new RegExp(String.raw`\b[Hh]er ${next}\b`);
};

describe("rhythm", () => {
	const quotes = () =>
		(["tradeCompleted", "draftNight", "seasonEnd"] as const).flatMap(
			(occasion) =>
				collect({ occasion, facts: FACTS_BY_OCCASION[occasion] }, SHARE_QUOTES),
		);

	test("a quote is the lead plus at most one more part, on distinct topics", () => {
		for (const quote of quotes()) {
			const frames = framesOf(quote);
			assert.isAtMost(frames.length, 2, quote.text);
			assert.strictEqual(
				frames.filter((frame) => frame.part === "lead").length,
				1,
				quote.text,
			);
			const topics = frames.flatMap((frame) => frame.topic ?? []);
			assert.strictEqual(new Set(topics).size, topics.length, quote.text);
		}
	});

	test(
		"a tic on a 30 to 35 word lead never pushes a sentence past 35 words",
		() => {
			const voice = { ...VOICE, ticRate: 1 };
			const quotes = collect(
				{ voice, facts: TRADE_FACTS },
				SHARE_QUOTES,
				(quote) => quote.intent === "justifyPrice",
			);
			const longLeads = quotes.filter((quote) =>
				framesOf(quote).some(
					(frame) =>
						frame.part === "lead" &&
						words(frame.text).length >= LONG_LEAD_WORDS,
				),
			);
			assert.isNotEmpty(longLeads);
			assert.isTrue(
				longLeads.some((quote) =>
					quote.frameIds.some((id) => id.startsWith("tic.")),
				),
			);
			for (const quote of quotes) {
				for (const sentence of quote.text.match(/[^!.?]+[!.?]?/g) ?? []) {
					assert.isAtMost(
						words(sentence).length,
						MAX_SENTENCE_WORDS,
						quote.text,
					);
				}
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test("long leads and leads that close the topic stand alone", () => {
		const closes =
			/\b(?:that's all|that's about it|that's it|end of story|leave it there|leave it at that)\W*$/i;
		for (const quote of quotes()) {
			const frames = framesOf(quote);
			const lead = frames.find((frame) => frame.part === "lead")!;
			if (frames.length === 2) {
				assert.notMatch(lead.text, closes, quote.text);
				assert.isAtMost(
					words(quote.text).length,
					MAX_TWO_PART_WORDS,
					quote.text,
				);
			}
		}
	});
});

describe("guards", () => {
	const PRONOUNS: Record<LeagueGender, RegExp> = {
		male: /\b(?:she|her|hers)\b/i,
		female: /\b(?:he|him|his)\b|(?<!you )\bguys\b/i,
	};

	test(
		"pronouns and guys follow the league gender, and His becomes her",
		() => {
			for (const gender of ["male", "female"] as const) {
				const quotes = collect({ gender }, SHARE_QUOTES);
				for (const quote of quotes) {
					assert.notMatch(quote.text, PRONOUNS[gender], quote.text);
				}
			}
			const quote = firstWithCapitalHis();
			assert.isDefined(quote);
			assert.match(quote!.text, herBeforeNextWord(quote!));
		},
		SAMPLING_TIMEOUT_MS,
	);

	test("lint sees named facts only, never pronouns or guys", () => {
		const values = lintFactValues(
			{ playerName: "Dayo Okafor", record: "6-3" },
			"female",
		);
		assert.sameMembers([...values], ["Dayo Okafor", "6-3"]);
	});

	test(
		"kickers and punters never get a room",
		() => {
			for (const position of ["K", "P"]) {
				const facts = { ...TRADE_FACTS, position };
				for (const quote of collect({ facts }, SHARE_QUOTES)) {
					for (const frame of framesOf(quote)) {
						assert.notInclude(frame.text, "{positionRoom}", frame.id);
					}
				}
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test("openings compare rendered text", () => {
		const frame = (text: string): QuoteFrame => ({
			id: text,
			occasions: ["seasonEnd"],
			intent: "lockerRoom",
			candid: true,
			register: "plain",
			part: "lead",
			text,
		});
		const render = (text: string) =>
			expandFrame(text, (options) => options[0]!, { guys: "players" });
		const ours = openingsOf(frame("Our {guys} know where they stand."), {
			render,
		});
		const theirs = openingsOf(frame("Our players know the deal."), { render });
		assert.isTrue(ours.some((opening) => theirs.includes(opening)));
	});

	test(
		"a later part never restates a fact or an opening from an earlier part",
		() => {
			const repeatable = new Set(["playerLastName", ...GENDERED_KEYS]);
			const slotsOf = (frame: QuoteFrame) =>
				[...frame.text.matchAll(/{(\w+)}/g)]
					.map((match) => match[1]!)
					.filter((slot) => !repeatable.has(slot));
			const cases = (["seasonEnd", "tradeDeadline"] as const).flatMap(
				(occasion) =>
					(["male", "female"] as const).map((gender) => ({ occasion, gender })),
			);
			for (const { occasion, gender } of cases) {
				const facts = {
					record: "6-3",
					recordLastSeason: "9-8",
					teamRegion: "Denver",
				};
				for (const quote of collect(
					{ occasion, facts, gender },
					SHARE_QUOTES,
				)) {
					const slots = framesOf(quote).flatMap((frame) => [
						...new Set(slotsOf(frame)),
					]);
					assert.strictEqual(new Set(slots).size, slots.length, quote.text);
					const render = (text: string) =>
						expandFrame(
							text,
							(options) => options[0]!,
							slotValues(facts, gender),
						);
					const openings = framesOf(quote).map(
						(frame) => new Set(openingsOf(frame, { render })),
					);
					openings.forEach((mine, i) =>
						openings.slice(i + 1).forEach((theirs) => {
							const shared = [...mine].filter((opening) => theirs.has(opening));
							assert.deepEqual(shared, [], quote.text);
						}),
					);
				}
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"a premise correction opens the quote instead of contradicting it",
		() => {
			const premise = /^(?:That's not|There's an assumption)/;
			const quotes = collect(
				{ traits: { ...NEUTRAL_TRAITS, candor: 0 }, occasion: "seasonEnd" },
				SHARE_QUOTES,
			);
			const corrected = quotes.filter((quote) =>
				framesOf(quote).some((frame) => premise.test(frame.text)),
			);
			assert.isAbove(corrected.length, 0);
			for (const quote of corrected) {
				assert.match(framesOf(quote)[0]!.text, premise, quote.text);
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"a seventh-round trade never prices the deal with the round",
		() => {
			const facts = { ...TRADE_FACTS, round: "seventh" };
			const quotes = [undefined, COLD_PARTNER].flatMap((relationship) =>
				collect({ facts, relationship }, SHARE_QUOTES),
			);
			assert.isTrue(quotes.some((quote) => quote.intent === "aboutPartner"));
			const allowed = new Set(
				QUOTE_FRAMES.filter((frame) => frame.allowRound).map(
					(frame) => frame.id,
				),
			);
			for (const quote of quotes) {
				for (const frame of framesOf(quote)) {
					if (ROUND_SLOT.test(frame.text)) {
						assert.isTrue(allowed.has(frame.id), quote.text);
					}
				}
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test(
		"frame requirements gate selection on the event facts",
		() => {
			const { round: _round, pickSeason: _season, ...noPick } = TRADE_FACTS;
			const cases = [
				{ facts: noPick, banned: "pickSent" },
				{ facts: { ...TRADE_FACTS, round: "seventh" }, banned: "earlyPick" },
				{ facts: { ...TRADE_FACTS, playerAge: "33" }, banned: "ageUnder27" },
			] as const;
			for (const { facts, banned } of cases) {
				for (const quote of collect({ facts }, SHARE_QUOTES)) {
					for (const frame of framesOf(quote)) {
						assert.notInclude(frame.requires ?? [], banned, frame.id);
					}
				}
			}
		},
		SAMPLING_TIMEOUT_MS,
	);
});
