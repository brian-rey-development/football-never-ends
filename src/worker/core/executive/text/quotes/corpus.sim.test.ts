import type { Rng } from "@fne/kernel";
import { assert, beforeAll, describe, test } from "vitest";
import { PHASE } from "../../../../../common/constants.ts";
import type {
	GmExecutive,
	QuoteOccasion,
} from "../../../../../common/executiveTypes.ts";
import type { PlayerBioInfoProcessed } from "../../../../../common/types/player.ts";
import names from "../../../../../../data/names.json";
import femaleNames from "../../../../../../data/names-female.json";
import { resetG } from "../../../../../test/helpers.ts";
import { loadNames } from "../../../../util/loadNames.ts";
import { generateExecutives } from "../../gm/generate.ts";
import { executiveRng } from "../../kernel/rng.ts";
import { loadQuoteCorpus } from "./corpus.ts";
import { QUOTE_FRAMES } from "./frames.ts";
import {
	emptyQuoteUsage,
	generateQuote,
	lintFactValues,
	type QuoteFacts,
	type QuoteUsage,
} from "./generate.ts";
import { lintQuote } from "./lint.ts";
import type { LeagueGender } from "./positions.ts";

beforeAll(loadQuoteCorpus);

const SEED = 31337;
const SEASON = 2027;
const GM_COUNT = 31;
const CORPUS_SIZE = 10_000;
const MAX_CALLS = CORPUS_SIZE * 4;
const WEEKS_PER_SEASON = 40;
const MAX_FOURGRAM_SHARE = 0.01;
const DISTINCT_BIGRAM_FLOOR = 0.05;
const SEEDS = [SEED, 1, 777, 90_210];
const MAX_SEED_FOURGRAM_SHARE = 0.011;
const MAX_MEAN_FOURGRAM_SHARE = 0.009;
const MIN_REPEAT_GAP = 100;
const MIN_TIC_DENSITY = 0.45;
const CORPUS_TIMEOUT_MS = 120_000;
const MIN_MEDIAN_SENTENCE = 15;
// The user prefers long spoken sentences, and batch 1 sits at 22, so the
// ceiling leaves room above it.
const MAX_MEDIAN_SENTENCE = 24;
const SHORT_SENTENCE_WORDS = 5;
const LONG_SENTENCE_WORDS = 20;
const MAX_SHORT_SHARE = 0.1;
const MIN_LONG_SHARE = 0.3;
// Share of all sentences in a pool, matching the batch prompt's quota of at
// most 8 of 30 fragments per joint. Batch 1 v1 hinged 41% of its sentences on
// ", and" and would fail.
const MAX_JOINT_SHARE = 0.2;
const SAMPLE_SIZE = 100;
const SAMPLE_URL = new URL(
	"../../../../../../build/quote-sample.md",
	import.meta.url,
);

type NodeFs = {
	writeFile: (url: URL, data: string) => Promise<void>;
	mkdir: (url: URL, options: { recursive: true }) => Promise<unknown>;
};

const env = (
	globalThis as { process?: { env: Record<string, string | undefined> } }
).process?.env;

const loadFs = async (): Promise<NodeFs> => {
	// @ts-expect-error The web tsconfig does not include Node types
	const fs = await import("node:fs/promises");
	return fs as NodeFs;
};

// Events per AI team in a season: a couple of trades, a couple of quoted
// picks, one deadline, one season end and a handful of signings. Weighting by
// them keeps the corpus close to the mix a league feed shows.
const OCCASION_EVENTS: readonly (readonly [QuoteOccasion, number])[] = [
	["tradeCompleted", 2],
	["draftNight", 2],
	["tradeDeadline", 1],
	["seasonEnd", 1],
	["signing", 4],
];
const OCCASIONS = OCCASION_EVENTS.map(([occasion]) => occasion);

type NameRow = readonly [string, number];

const SPOKEN_NAME = /^[A-Z][a-z]+(?:['A-Z][a-z]+)*$/;

const cumulative = (weights: Record<string, number>): NameRow[] => {
	let total = 0;
	return Object.entries(weights)
		.filter(([name]) => SPOKEN_NAME.test(name))
		.map(([name, weight]): NameRow => {
			total += weight;
			return [name, total];
		});
};

const drawName = (rng: Rng, rows: readonly NameRow[]) => {
	const target = rng() * rows.at(-1)![1];
	return rows.find(([, bound]) => target < bound)![0];
};

const FIRST_NAMES: Record<LeagueGender, readonly NameRow[]> = {
	male: cumulative(names.countries.USA.first),
	female: cumulative(femaleNames.countries.USA),
};
const LAST_NAMES = cumulative(names.countries.USA.last);
const REGIONS = [
	"Seattle",
	"Denver",
	"Tampa",
	"Cleveland",
	"Sacramento",
	"Memphis",
	"Boston",
	"Phoenix",
	"Portland",
	"Charlotte",
	"Omaha",
	"Detroit",
	"San Antonio",
	"Baltimore",
	"Austin",
	"Pittsburgh",
];
const POSITIONS = [
	"QB",
	"RB",
	"WR",
	"TE",
	"OL",
	"DL",
	"LB",
	"CB",
	"S",
	"K",
	"P",
];
const ROUNDS = [
	"first",
	"second",
	"third",
	"fourth",
	"fifth",
	"sixth",
	"seventh",
];
const NUMBER_WORDS = ["one", "two", "three", "four", "five"];
const AFTERMATHS = [
	"the knee injury",
	"the ankle injury",
	"the torn ACL",
	"the shoulder injury",
	"the broken foot",
];
const PICK_SEASONS = ["2027", "2028", "2029"];
const PLAYER_AGES = { min: 22, max: 34 };
const DRAFT_AGES = { min: 20, max: 24 };
const GAMES = 17;
const DEADLINE_GAMES = { min: 7, max: 10 };
const MAX_PICK = 224;
const PICK_CHANCE = 0.7;
const PARTNER_USER_CHANCE = 0.25;
const AFTERMATH_CHANCE = 0.06;

type Span = { min: number; max: number };

const pick = <T>(rng: Rng, items: readonly T[]): T =>
	items[Math.floor(rng() * items.length)]!;

const between = (rng: Rng, { min, max }: Span) =>
	min + Math.floor(rng() * (max - min + 1));

// Each game is a coin flip, so records bunch around .500 the way a league's
// standings do instead of spreading evenly from 0-17 to 17-0.
const record = (rng: Rng, games: number) => {
	const wins = Array.from({ length: games }, () => rng() < 0.5).filter(
		Boolean,
	).length;
	return `${wins}-${games - wins}`;
};

const playerName = (
	rng: Rng,
	gender: LeagueGender,
	taken: ReadonlySet<string>,
) => {
	let last = drawName(rng, LAST_NAMES);
	while (taken.has(last)) {
		last = drawName(rng, LAST_NAMES);
	}
	return { first: drawName(rng, FIRST_NAMES[gender]), last };
};

const playerFacts = (
	rng: Rng,
	ctx: FactContext,
	ages: Span = PLAYER_AGES,
): QuoteFacts => {
	const { first, last } = playerName(rng, ctx.gender, ctx.gmSurnames);
	return {
		playerName: `${first} ${last}`,
		playerLastName: last,
		playerAge: String(between(rng, ages)),
		position: pick(rng, POSITIONS),
	};
};

const teamFacts = (rng: Rng, games = between(rng, { min: 1, max: GAMES })) => ({
	record: record(rng, games),
	recordLastSeason: record(rng, GAMES),
	teamRegion: pick(rng, REGIONS),
});

const pickFacts = (rng: Rng): QuoteFacts =>
	rng() < PICK_CHANCE
		? { round: pick(rng, ROUNDS), pickSeason: pick(rng, PICK_SEASONS) }
		: {};

const partnerFacts = (rng: Rng, ctx: FactContext): QuoteFacts => {
	const partner = pick(rng, ctx.partners);
	return {
		partnerRegion: pick(rng, REGIONS),
		partnerGmFirst: partner.firstName,
		partnerGmLast: partner.lastName,
		priorDeals: pick(rng, NUMBER_WORDS),
	};
};

type FactContext = {
	gender: LeagueGender;
	gmSurnames: ReadonlySet<string>;
	partners: readonly CorpusGm[];
};

type Synth = (rng: Rng, ctx: FactContext) => QuoteFacts;

const OCCASION_SYNTH: Record<QuoteOccasion, Synth> = {
	tradeCompleted: (rng, ctx) => ({
		...playerFacts(rng, ctx),
		...teamFacts(rng),
		...pickFacts(rng),
		...partnerFacts(rng, ctx),
	}),
	draftNight: (rng, ctx) => ({
		...playerFacts(rng, ctx, DRAFT_AGES),
		...teamFacts(rng),
		round: pick(rng, ROUNDS),
		pickNumber: String(1 + Math.floor(rng() * MAX_PICK)),
		pickSeason: String(SEASON),
	}),
	tradeDeadline: (rng) => ({
		...teamFacts(rng, between(rng, DEADLINE_GAMES)),
		position: pick(rng, POSITIONS),
	}),
	seasonEnd: (rng) => teamFacts(rng, GAMES),
	signing: (rng, ctx) => ({
		...playerFacts(rng, ctx),
		...teamFacts(rng),
		contractYears: pick(rng, NUMBER_WORDS),
	}),
};

const synthFacts = (
	rng: Rng,
	occasion: QuoteOccasion,
	ctx: FactContext,
): QuoteFacts => {
	const facts = OCCASION_SYNTH[occasion](rng, ctx);
	return rng() < AFTERMATH_CHANCE && facts.playerName !== undefined
		? { ...facts, aftermath: pick(rng, AFTERMATHS) }
		: facts;
};

type CorpusQuote = {
	text: string;
	frameIds: string[];
	intent: string;
	occasion: QuoteOccasion;
	gm: CorpusGm;
	relationship?: number;
	facts: QuoteFacts;
};

const toCumSum = (weights: Record<string, number>): [string, number][] => {
	let total = 0;
	return Object.entries(weights).map(([name, weight]) => {
		total += weight;
		return [name, total];
	});
};

const realBio = (
	base: PlayerBioInfoProcessed,
	first: Record<string, number>,
): PlayerBioInfoProcessed => ({
	...base,
	countries: {
		USA: { first: toCumSum(first), last: toCumSum(names.countries.USA.last) },
	},
	frequencies: [["USA", 1]],
});

type CorpusGm = GmExecutive & { league: LeagueGender };

const FEMALE_LEAGUE_EID_OFFSET = 100;
const MALE_LEAGUE_GMS = 16;

const leagueGms = (
	seed: number,
	bios: Record<LeagueGender, PlayerBioInfoProcessed>,
	league: LeagueGender,
): CorpusGm[] =>
	generateExecutives({
		seed,
		season: SEASON,
		phase: PHASE.PRESEASON,
		teams: Array.from({ length: GM_COUNT + 1 }, (_, tid) => ({ tid })),
		userTids: [0],
		spectator: false,
		bios,
		leagueGender: league,
		firstEid: league === "male" ? 1 : FEMALE_LEAGUE_EID_OFFSET,
	}).map((gm) => ({ ...gm, league }));

const makeBios = async () => {
	resetG();
	const base = await loadNames();
	return {
		male: realBio(base, names.countries.USA.first),
		female: realBio(base, femaleNames.countries.USA),
	};
};

const makeGms = (
	seed: number,
	bios: Record<LeagueGender, PlayerBioInfoProcessed>,
): CorpusGm[] => [
	...leagueGms(seed, bios, "male").slice(0, MALE_LEAGUE_GMS),
	...leagueGms(seed, bios, "female").slice(0, GM_COUNT - MALE_LEAGUE_GMS),
];

const factContexts = (gms: readonly CorpusGm[]): FactContext[] => {
	const gmSurnames = new Set(gms.map((gm) => gm.lastName));
	return gms.map((gm) => ({
		gender: gm.league,
		gmSurnames,
		partners: gms.filter((other) => other.league === gm.league && other !== gm),
	}));
};

const relationshipFor = (rng: Rng, occasion: QuoteOccasion) =>
	occasion === "tradeCompleted" && rng() < PARTNER_USER_CHANCE
		? Math.round((rng() * 2 - 1) * 100) / 100
		: undefined;

const weekIndexOf = (week: number) =>
	(SEASON + Math.floor(week / WEEKS_PER_SEASON)) * 100 +
	(week % WEEKS_PER_SEASON);

const pickOccasion = (rng: Rng) => {
	let total = 0;
	const cumulative = OCCASION_EVENTS.map(([occasion, weight]) => {
		total += weight;
		return [occasion, total] as const;
	});
	const target = rng() * total;
	return cumulative.find(([, bound]) => target < bound)![0];
};

type CallInput = {
	seed: number;
	gms: readonly CorpusGm[];
	contexts: readonly FactContext[];
	rngs: readonly Rng[];
	factRng: Rng;
	usage: QuoteUsage;
};

const callFor = (input: CallInput, call: number): CorpusQuote | undefined => {
	const index = call % input.gms.length;
	const gm = input.gms[index]!;
	const occasion = pickOccasion(input.factRng);
	const facts = synthFacts(input.factRng, occasion, input.contexts[index]!);
	const relationship = relationshipFor(input.factRng, occasion);
	const quote = generateQuote({
		...gm,
		gender: gm.league,
		occasion,
		facts,
		relationship,
		weekIndex: weekIndexOf(Math.floor(call / input.gms.length)),
		rng: input.rngs[index]!,
		usage: input.usage,
	});
	return quote === undefined
		? undefined
		: { ...quote, occasion, gm, relationship, facts };
};

const buildCorpus = (seed: number, gms: readonly CorpusGm[]): CorpusQuote[] => {
	const input: CallInput = {
		seed,
		gms,
		contexts: factContexts(gms),
		rngs: gms.map((gm) => executiveRng(seed, gm.eid, "quotes")),
		factRng: executiveRng(seed, 0, "quotes"),
		usage: emptyQuoteUsage(),
	};
	const corpus: CorpusQuote[] = [];
	for (let call = 0; call < MAX_CALLS && corpus.length < CORPUS_SIZE; call++) {
		const quote = callFor(input, call);
		if (quote !== undefined) {
			corpus.push(quote);
		}
	}
	return corpus;
};

const tokens = (text: string) =>
	text
		.toLowerCase()
		.replace(/[^\d\s'a-z-]/g, " ")
		.split(/\s+/)
		.filter(Boolean);

const ngrams = (words: readonly string[], n: number) =>
	words
		.slice(0, words.length - n + 1)
		.map((_, i) => words.slice(i, i + n).join(" "));

const topFourgram = (corpus: readonly CorpusQuote[]) => {
	const counts = new Map<string, number>();
	for (const quote of corpus) {
		for (const gram of new Set(ngrams(tokens(quote.text), 4))) {
			counts.set(gram, (counts.get(gram) ?? 0) + 1);
		}
	}
	const [gram, count] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a));
	return { gram, share: count / corpus.length };
};

const distinctBigramRatio = (corpus: readonly CorpusQuote[]) => {
	const all = corpus.flatMap((quote) => ngrams(tokens(quote.text), 2));
	return new Set(all).size / all.length;
};

const sentencesOf = (text: string) =>
	(text.match(/[^!.?]+[!.?]?/g) ?? [])
		.map((sentence) => sentence.trim())
		.filter((sentence) => tokens(sentence).length > 0);

const median = (values: readonly number[]) => {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)]!;
};

const FRAME_BY_ID = new Map(QUOTE_FRAMES.map((frame) => [frame.id, frame]));

const framesOf = (quote: CorpusQuote) =>
	quote.frameIds.flatMap((id) => FRAME_BY_ID.get(id) ?? []);

const leadOf = (quote: CorpusQuote) =>
	framesOf(quote).find((frame) => frame.part === "lead")!;

const poolOf = (quote: CorpusQuote) => `${quote.occasion}-${quote.intent}`;

// Imported pools are measured on their own, because the hand-written pools
// they replace are the staccato the user rejected.
const importedByPool = (corpus: readonly CorpusQuote[]) => {
	const pools = new Map<string, CorpusQuote[]>();
	for (const quote of corpus.filter((q) => leadOf(q).imported === true)) {
		pools.set(poolOf(quote), [...(pools.get(poolOf(quote)) ?? []), quote]);
	}
	return pools;
};

type Rhythm = { median: number; short: number; long: number; count: number };

const rhythmOf = (quotes: readonly CorpusQuote[]): Rhythm => {
	const lengths = quotes.flatMap((quote) =>
		sentencesOf(quote.text).map((sentence) => tokens(sentence).length),
	);
	const share = (keep: (n: number) => boolean) =>
		lengths.filter(keep).length / lengths.length;
	return {
		median: median(lengths),
		short: share((n) => n <= SHORT_SENTENCE_WORDS),
		long: share((n) => n >= LONG_SENTENCE_WORDS),
		count: lengths.length,
	};
};

const JOINTS = [", and ", ", but ", ", because "] as const;

const jointShares = (quotes: readonly CorpusQuote[]) => {
	const sentences = quotes.flatMap((quote) => sentencesOf(quote.text));
	const firsts = sentences
		.map(
			(sentence) =>
				JOINTS.map((joint) => [joint, sentence.indexOf(joint)] as const)
					.filter(([, at]) => at >= 0)
					.sort(([, a], [, b]) => a - b)[0]?.[0],
		)
		.filter((joint) => joint !== undefined);
	return Object.fromEntries(
		JOINTS.map((joint) => [
			joint.trim(),
			firsts.filter((first) => first === joint).length / sentences.length,
		]),
	);
};

const nearestRepeat = (corpus: readonly CorpusQuote[]) => {
	const last = new Map<string, number>();
	let nearest = { id: "", gap: Number.POSITIVE_INFINITY };
	corpus.forEach((quote, i) => {
		for (const frame of framesOf(quote)) {
			const gap = i - (last.get(frame.id) ?? Number.NEGATIVE_INFINITY);
			nearest = gap < nearest.gap ? { id: frame.id, gap } : nearest;
			last.set(frame.id, i);
		}
	});
	return nearest;
};

const labelOf = (quote: CorpusQuote) => {
	const lead = leadOf(quote);
	const extras = quote.frameIds.filter((id) => !FRAME_BY_ID.has(id));
	const relation =
		quote.relationship === undefined
			? ""
			: `, relationship ${quote.relationship}`;
	return [
		`${lead.imported === true ? "[NEW] " : ""}${quote.occasion} / ${quote.intent} / ${lead.candid ? "candid" : "guarded"}`,
		`tone ${lead.tone ?? "none"}${relation}`,
		`${quote.gm.archetype} GM ${quote.gm.firstName} ${quote.gm.lastName} (eid ${quote.gm.eid}, ${quote.gm.voice.sentenceParts} parts, tics ${quote.gm.voice.tics.join("+")})`,
		`${quote.gm.league} league`,
		extras.length === 0 ? "plain" : extras.join(" "),
	].join(" | ");
};

const OCCASION_ORDER = new Map(OCCASIONS.map((occasion, i) => [occasion, i]));

const sampleOf = (corpus: readonly CorpusQuote[]) => {
	const step = Math.floor(corpus.length / SAMPLE_SIZE);
	return Array.from({ length: SAMPLE_SIZE }, (_, i) => corpus[i * step]!).sort(
		(a, b) => OCCASION_ORDER.get(a.occasion)! - OCCASION_ORDER.get(b.occasion)!,
	);
};

const writeSample = async (corpus: readonly CorpusQuote[]) => {
	const lines = sampleOf(corpus).map(
		(quote, i) =>
			`${i + 1}. [${labelOf(quote)}]\n   "${quote.text}"\n   frames: ${quote.frameIds.join(", ")}\n`,
	);
	const header = `# Quote sample, ${SAMPLE_SIZE} of ${corpus.length} generated quotes (seed ${SEED}), ordered by occasion. [NEW] marks a lead from an imported pool.\n\n`;
	const fs = await loadFs();
	await fs.mkdir(new URL(".", SAMPLE_URL), { recursive: true });
	await fs.writeFile(SAMPLE_URL, header + lines.join("\n"));
};

const corpora = new Map<number, CorpusQuote[]>();
let corpus: CorpusQuote[] = [];

beforeAll(async () => {
	const bios = await makeBios();
	for (const seed of SEEDS) {
		corpora.set(seed, buildCorpus(seed, makeGms(seed, bios)));
	}
	corpus = corpora.get(SEED)!;
	if (env?.["WRITE_QUOTE_SAMPLE"] === "1") {
		await writeSample(corpus);
	}
}, CORPUS_TIMEOUT_MS);

describe("quote corpus", () => {
	test("reaches its size across every occasion", () => {
		assert.strictEqual(corpus.length, CORPUS_SIZE);
		const occasions = new Set(corpus.map((quote) => quote.occasion));
		assert.strictEqual(occasions.size, OCCASIONS.length);
	});

	test("every quote lints clean", () => {
		for (const quote of corpus) {
			const issues = lintQuote(quote.text, [
				...lintFactValues(quote.facts, quote.gm.league),
			]);
			assert.deepEqual(issues, [], quote.text);
		}
	});

	test("no 4-gram appears in more than 1% of quotes", () => {
		const { gram, share } = topFourgram(corpus);
		console.log(
			`top 4-gram "${gram}" in ${(share * 100).toFixed(2)}% of quotes`,
		);
		assert.isAtMost(share, MAX_FOURGRAM_SHARE, gram);
	});

	test("the 4-gram cap holds across seeds", () => {
		const shares = SEEDS.map((seed) => {
			const { gram, share } = topFourgram(corpora.get(seed)!);
			console.log(
				`seed ${seed}: top 4-gram "${gram}" in ${(share * 100).toFixed(2)}%`,
			);
			assert.isAtMost(share, MAX_SEED_FOURGRAM_SHARE, `${seed} ${gram}`);
			return share;
		});
		const mean = shares.reduce((sum, share) => sum + share, 0) / shares.length;
		assert.isAtMost(mean, MAX_MEAN_FOURGRAM_SHARE);
	});

	test("a GM's tics show in most of his quotes", () => {
		const ticked = corpus.filter((quote) =>
			quote.frameIds.some((id) => id.startsWith("tic.")),
		).length;
		const density = ticked / corpus.length;
		console.log(`observed tic density ${density.toFixed(3)}`);
		assert.isAtLeast(density, MIN_TIC_DENSITY);
	});

	test("bigram variety stays above its floor", () => {
		const ratio = distinctBigramRatio(corpus);
		console.log(`distinct bigram ratio ${ratio.toFixed(4)}`);
		assert.isAtLeast(ratio, DISTINCT_BIGRAM_FLOOR);
	});

	test("no frame comes back within 100 league quotes", () => {
		const { id, gap } = nearestRepeat(corpus);
		console.log(`nearest frame repeat ${id} after ${gap} quotes`);
		assert.isAtLeast(gap, MIN_REPEAT_GAP, id);
	});

	test("imported pools speak in long spoken sentences", () => {
		for (const [pool, quotes] of importedByPool(corpus)) {
			const rhythm = rhythmOf(quotes);
			console.log(`${pool} rhythm ${JSON.stringify(rhythm)}`);
			assert.isAtLeast(rhythm.median, MIN_MEDIAN_SENTENCE, pool);
			assert.isAtMost(rhythm.median, MAX_MEDIAN_SENTENCE, pool);
			assert.isAtMost(rhythm.short, MAX_SHORT_SHARE, pool);
			assert.isAtLeast(rhythm.long, MIN_LONG_SHARE, pool);
		}
	});

	test("no single joint carries an imported pool", () => {
		for (const [pool, quotes] of importedByPool(corpus)) {
			const shares = jointShares(quotes);
			console.log(`${pool} joints ${JSON.stringify(shares)}`);
			for (const [joint, share] of Object.entries(shares)) {
				assert.isAtMost(share, MAX_JOINT_SHARE, `${pool} ${joint}`);
			}
		}
	});
});
