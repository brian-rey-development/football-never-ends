import { assert, describe, test } from "vitest";
import type {
	ExecutiveArchetype,
	QuoteOccasion,
} from "../../../../../common/executiveTypes.ts";
import { POSITION_GROUP } from "../../kernel/archetypes.ts";
import {
	AFTERMATH_FACTS,
	GENDERED_KEYS,
	OCCASION_FACTS,
	OCCASION_INTENTS,
	QUOTE_FACT_KEYS,
	QUOTE_FRAMES,
	type GenderedKey,
	type QuoteFactKey,
	type QuoteFrame,
	type QuoteTone,
} from "./frames.ts";
import { roundFacts } from "./facts.ts";
import { expandFrame, lintFrame, lintQuote } from "./lint.ts";
import { POSITION_SPEECH, positionFacts } from "./positions.ts";

const OCCASIONS: readonly QuoteOccasion[] = [
	"tradeCompleted",
	"draftNight",
	"tradeDeadline",
	"seasonEnd",
	"signing",
];

const ARCHETYPES: readonly ExecutiveArchetype[] = [
	"gambler",
	"draftBuilder",
	"accountant",
	"traditionalist",
	"opportunist",
];

const TONES: readonly QuoteTone[] = ["warm", "neutral", "cold"];

const NAMED_FACTS: Record<Exclude<QuoteFactKey, GenderedKey>, string> = {
	playerName: "Dayo Okafor",
	playerLastName: "Okafor",
	playerAge: "24",
	position: "OL",
	positionName: "offensive lineman",
	positionRoom: "offensive line",
	record: "7-2",
	recordLastSeason: "9-8",
	round: "third",
	aRound: "a third",
	pickNumber: "14",
	pickSeason: "2028",
	contractYears: "four",
	partnerRegion: "Seattle",
	partnerGmFirst: "Marcus",
	partnerGmLast: "Vance",
	priorDeals: "two",
	teamRegion: "Denver",
	aftermath: "the knee injury",
};

const GENDERED: readonly Record<GenderedKey, string>[] = [
	{ he: "he", He: "He", him: "him", his: "his", His: "His", guys: "guys" },
	{ he: "she", He: "She", him: "her", his: "her", His: "Her", guys: "players" },
];

const SAMPLE_FACTS = GENDERED.map((gendered): Record<QuoteFactKey, string> => ({
	...NAMED_FACTS,
	...gendered,
}));

const isNamedKey = (slot: string): slot is keyof typeof NAMED_FACTS =>
	Object.hasOwn(NAMED_FACTS, slot);

const factValuesOf = (text: string) =>
	slotsOf(text)
		.filter(isNamedKey)
		.map((slot) => NAMED_FACTS[slot]);

const MIN_CANDID = 8;
const MIN_GUARDED = 4;
const MIN_STARTING_LEADS = 2;
const MIN_LEAN = 15;
const MIN_PARTNER_PER_TONE = 8;
const MIN_AFTERMATH_PER_TONE = 6;
const MAX_COLD_WORDS = 12;
const MAX_GUYS_SLOTS = 25;
const MIN_DEFLECTIONS_PER_KIND = 3;
const CHAIN_WORDS = 15;
const MIN_CHAIN_SHARE = 0.15;
const LONG_WORDS = 20;
const MAX_AND_SO_SKELETONS = 15;
const AND_SO_SKELETON = /, and .+, so /;
const MAX_REFUSAL_RUNS = 8;
const REFUSAL = /\bI'm not\b|\bI won't\b|\bI'd rather not\b/;
const MAX_AND_I_SHARE = 0.3;
const AND_I = /, and I\b/;

const OPENER_CAPS: readonly [string, number][] = [
	["Ask me", 6],
	["We're {record}", 8],
	["At {record}", 8],
	["That's all", 6],
	["That's it", 6],
];

const DEFLECTIONS: Record<string, RegExp> = {
	storyDeferral: /\bthere's a story\b|tell you (?:some other|another) time/i,
	ownerOrCoachHandoff:
		/\bownership\b|\bowner\b|coaches' (?:call|question)|question for the coaches|coordinators' call|ask (?:our|the) coach/i,
	hypotheticalRefusal: /hypothetical|a lot of ifs|what-ifs/i,
	premiseCorrection:
		/that's not (?:what happened|correct|right|accurate)|assumption in there|aren't (?:right|accurate)|not what you're hearing/i,
};

const POSITION_FACTS: readonly QuoteFactKey[] = [
	"position",
	"positionName",
	"positionRoom",
];
const PLAYER_CORE: readonly QuoteFactKey[] = [
	"playerName",
	"playerLastName",
	...POSITION_FACTS,
];

const CORE_FACTS: Record<QuoteOccasion, readonly QuoteFactKey[]> = {
	tradeCompleted: [...PLAYER_CORE, "round"],
	draftNight: [...PLAYER_CORE, "round"],
	tradeDeadline: ["record"],
	seasonEnd: ["record"],
	signing: PLAYER_CORE,
};

const PARTNER_CORE: readonly QuoteFactKey[] = [
	...PLAYER_CORE,
	"round",
	"partnerRegion",
	"partnerGmFirst",
];

const AFTERMATH_CORE: readonly QuoteFactKey[] = [
	"aftermath",
	"playerName",
	"playerLastName",
];

const PARTNER_SLOTS = [
	"partnerRegion",
	"partnerGmFirst",
	"partnerGmLast",
	"priorDeals",
];

const LOWERCASE_SLOTS = [
	"aRound",
	"he",
	"him",
	"his",
	"guys",
	"aftermath",
	"priorDeals",
	"positionName",
	"positionRoom",
	"contractYears",
];

const NUMBER_SENSITIVE_VERB =
	/^(?:'s|\s+(?:is|are|was|were|has|have|does|do|isn't|aren't|wasn't|weren't|hasn't|haven't|doesn't|don't)\b)/;

const slotsOf = (text: string) =>
	[...text.matchAll(/{(\w+)}/g)].map((match) => match[1]!);

const isGendered = (slot: string) => GENDERED_KEYS.some((key) => key === slot);

const factSlotsOf = (text: string) =>
	slotsOf(text).filter((slot) => !isGendered(slot));

const pool = (occasion: QuoteOccasion, intent: string, candid: boolean) =>
	QUOTE_FRAMES.filter(
		(frame) =>
			frame.occasions.includes(occasion) &&
			frame.intent === intent &&
			frame.candid === candid,
	);

const byIntent = (intent: string, candid?: boolean) =>
	QUOTE_FRAMES.filter(
		(frame) =>
			frame.intent === intent &&
			(candid === undefined || frame.candid === candid),
	);

const startingLeads = (
	frames: readonly QuoteFrame[],
	core: readonly QuoteFactKey[],
) =>
	frames.filter(
		(frame) =>
			frame.part === "lead" &&
			factSlotsOf(frame.text).length > 0 &&
			factSlotsOf(frame.text).every((slot) => core.some((key) => key === slot)),
	);

const optionCounts = (text: string) =>
	[...text.matchAll(/\[([^[\]]*)]/g)].map(
		(match) => match[1]!.split("|").length,
	);

type Pick = (options: readonly string[]) => string;

const last: Pick = (options) => options.at(-1)!;
const longest: Pick = (options) =>
	options.reduce((best, option) =>
		option.length > best.length ? option : best,
	);

const pickOption = (target: number, option: number): Pick => {
	let index = 0;
	return (options) => options[index++ === target ? option : 0]!;
};

const optionPickers = (text: string): (() => Pick)[] => [
	() => last,
	...optionCounts(text).flatMap((count, target) =>
		Array.from(
			{ length: count },
			(_, option) => () => pickOption(target, option),
		),
	),
];

const lintFilled = (
	frame: QuoteFrame,
	pick: Pick,
	facts: Record<QuoteFactKey, string>,
) => {
	const text = expandFrame(frame.text, pick, facts);
	const issues = lintQuote(text, factValuesOf(frame.text));
	return frame.part === "lead"
		? issues
		: issues.filter((issue) => issue !== "noFact");
};

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

const first: Pick = (options) => options[0]!;

const sentencesOf = (frame: QuoteFrame) =>
	expandFrame(frame.text, first, SAMPLE_FACTS[0]!)
		.split(/(?<=\.)\s+/)
		.filter(Boolean);

const expansionsOf = (frame: QuoteFrame) =>
	[() => first, ...optionPickers(frame.text)].map((makePick) =>
		expandFrame(frame.text, makePick(), SAMPLE_FACTS[0]!).split(/(?<=\.)\s+/),
	);

const longSentenceSlots = (): string[][] =>
	QUOTE_FRAMES.flatMap((frame) => {
		const expansions = expansionsOf(frame);
		const width = Math.max(...expansions.map((sentences) => sentences.length));
		return Array.from({ length: width }, (_, index) =>
			expansions
				.map((sentences) => sentences[index] ?? "")
				.filter((sentence) => wordCount(sentence) >= LONG_WORDS),
		).filter((variants) => variants.length > 0);
	});

const slotsMatching = (slots: string[][], pattern: RegExp) =>
	slots.filter((variants) =>
		variants.some((sentence) => pattern.test(sentence)),
	).length;

const toned = (intent: string, tone: QuoteTone, candid: boolean) =>
	byIntent(intent, candid).filter((frame) => frame.tone === tone);

const chainPools = () => [
	...OCCASIONS.flatMap((occasion) => [
		...OCCASION_INTENTS.map((intent) => ({
			label: `${occasion} ${intent} candid`,
			frames: pool(occasion, intent, true),
		})),
		{
			label: `${occasion} justifyPrice guarded`,
			frames: pool(occasion, "justifyPrice", false),
		},
	]),
	...["aboutPartner", "aftermath"].flatMap((intent) =>
		(["warm", "neutral"] as const).flatMap((tone) =>
			[true, false].map((candid) => ({
				label: `${intent} ${tone} ${candid}`,
				frames: toned(intent, tone, candid),
			})),
		),
	),
];

const openerCount = (opener: string) => {
	const escaped = opener.replace(/[{}]/g, String.raw`\$&`);
	const pattern = new RegExp(
		String.raw`(?:^|[.]\s+|\[|\|)${escaped}(?!\w)`,
		"g",
	);
	return QUOTE_FRAMES.reduce(
		(sum, frame) => sum + [...frame.text.matchAll(pattern)].length,
		0,
	);
};

const allPools = () => [
	...OCCASIONS.flatMap((occasion) =>
		OCCASION_INTENTS.flatMap((intent) =>
			[true, false].map((candid) => ({
				label: `${occasion} ${intent} ${candid}`,
				frames: pool(occasion, intent, candid),
			})),
		),
	),
	...["aboutPartner", "aftermath"].flatMap((intent) =>
		[true, false].map((candid) => ({
			label: `${intent} ${candid}`,
			frames: byIntent(intent, candid),
		})),
	),
];

const assertToneCoverage = (
	intent: string,
	minimum: number,
	core: readonly QuoteFactKey[],
) => {
	for (const tone of TONES) {
		const frames = byIntent(intent).filter((frame) => frame.tone === tone);
		assert.isAtLeast(frames.length, minimum, `${intent} ${tone}`);
		for (const candid of [true, false]) {
			const leads = startingLeads(
				frames.filter((frame) => frame.candid === candid),
				core,
			);
			assert.isAtLeast(
				leads.length,
				MIN_STARTING_LEADS,
				`${intent} ${tone} ${candid}`,
			);
		}
	}
};

describe("QUOTE_FRAMES", () => {
	test("every option of every frame lints clean when filled", () => {
		for (const frame of QUOTE_FRAMES) {
			for (const makePick of optionPickers(frame.text)) {
				for (const facts of SAMPLE_FACTS) {
					const issues = lintFilled(frame, makePick(), facts);
					assert.deepEqual(issues, [], frame.id);
				}
			}
		}
	});

	test("the option picker reaches each option of one alternation", () => {
		const text = "[a|b|c] and [x|y].";
		const expansions = optionPickers(text).map((makePick) =>
			expandFrame(text, makePick(), {}),
		);
		assert.sameMembers(expansions, [
			"c and y.",
			"a and x.",
			"b and x.",
			"c and x.",
			"a and x.",
			"a and y.",
		]);
	});

	test("coverage per occasion and intent", () => {
		for (const occasion of OCCASIONS) {
			for (const intent of OCCASION_INTENTS) {
				const label = `${occasion} ${intent}`;
				const candid = pool(occasion, intent, true);
				const guarded = pool(occasion, intent, false);
				assert.isAtLeast(candid.length, MIN_CANDID, label);
				assert.isAtLeast(guarded.length, MIN_GUARDED, label);
				for (const frames of [candid, guarded]) {
					assert.isAtLeast(
						startingLeads(frames, CORE_FACTS[occasion]).length,
						MIN_STARTING_LEADS,
						label,
					);
				}
			}
		}
	});

	test("partner talk covers every tone in both pools", () => {
		assertToneCoverage("aboutPartner", MIN_PARTNER_PER_TONE, PARTNER_CORE);
	});

	test("aftermath covers every tone in both pools", () => {
		assertToneCoverage("aftermath", MIN_AFTERMATH_PER_TONE, AFTERMATH_CORE);
	});

	test("every archetype leans enough frames", () => {
		for (const archetype of ARCHETYPES) {
			const leaning = QUOTE_FRAMES.filter((frame) =>
				frame.lean?.includes(archetype),
			);
			assert.isAtLeast(leaning.length, MIN_LEAN, archetype);
		}
	});

	test("every pool has blunt and diplomatic variants", () => {
		for (const { label, frames } of allPools()) {
			for (const bluntness of ["blunt", "diplomatic"]) {
				assert.isTrue(
					frames.some((frame) => (frame.bluntness ?? bluntness) === bluntness),
					`${label} ${bluntness}`,
				);
			}
		}
	});

	test("every hand-written frame declares its bluntness", () => {
		for (const frame of QUOTE_FRAMES.filter((frame) => !frame.imported)) {
			assert.isDefined(frame.bluntness, frame.id);
		}
	});

	test("partner talk is gated to trades and to its tone contract", () => {
		for (const frame of byIntent("aboutPartner")) {
			assert.deepEqual(frame.occasions, ["tradeCompleted"], frame.id);
			if (frame.part !== "lead") {
				continue;
			}
			const slots = slotsOf(frame.text);
			const gate =
				frame.tone === "warm"
					? "partnerGmFirst"
					: frame.tone === "neutral"
						? "partnerRegion"
						: undefined;
			if (gate === undefined) {
				assert.isFalse(
					slots.some((slot) => PARTNER_SLOTS.includes(slot)),
					frame.id,
				);
			} else {
				assert.include(slots, gate, frame.id);
			}
		}
	});

	test("talkative pools carry long run-on sentences", () => {
		for (const { label, frames } of chainPools()) {
			const sentences = frames
				.filter((frame) => frame.part !== "close")
				.flatMap(sentencesOf);
			const long = sentences.filter(
				(sentence) => wordCount(sentence) >= CHAIN_WORDS,
			);
			assert.isAtLeast(long.length / sentences.length, MIN_CHAIN_SHARE, label);
		}
	});

	test("long sentences do not share one and-so skeleton", () => {
		const skeletons = QUOTE_FRAMES.flatMap(sentencesOf).filter(
			(sentence) =>
				wordCount(sentence) >= LONG_WORDS && AND_SO_SKELETON.test(sentence),
		);
		assert.isAtMost(skeletons.length, MAX_AND_SO_SKELETONS);
	});

	test("long sentences do not settle into a refusal mold", () => {
		const slots = longSentenceSlots();
		assert.isAtMost(slotsMatching(slots, REFUSAL), MAX_REFUSAL_RUNS);
		assert.isAtMost(
			slotsMatching(slots, AND_I) / slots.length,
			MAX_AND_I_SHARE,
		);
	});

	test("every kind of deflection shows up", () => {
		for (const [kind, pattern] of Object.entries(DEFLECTIONS)) {
			const matching = QUOTE_FRAMES.filter((frame) => pattern.test(frame.text));
			assert.isAtLeast(matching.length, MIN_DEFLECTIONS_PER_KIND, kind);
		}
	});

	test("stock sentence openers stay under their caps", () => {
		for (const [opener, cap] of OPENER_CAPS) {
			assert.isAtMost(openerCount(opener), cap, opener);
		}
	});

	test("a round never follows a hand-written article", () => {
		for (const frame of QUOTE_FRAMES) {
			assert.notMatch(frame.text, /\ban?\s+{round}/i, frame.id);
		}
	});

	test("tone marks exactly the partner and aftermath frames", () => {
		for (const frame of QUOTE_FRAMES) {
			const toned =
				frame.intent === "aboutPartner" || frame.intent === "aftermath";
			assert.strictEqual(frame.tone !== undefined, toned, frame.id);
		}
	});

	test("partner talk only runs where the partner is known", () => {
		for (const frame of byIntent("aboutPartner")) {
			for (const occasion of frame.occasions) {
				assert.include(OCCASION_FACTS[occasion], "partnerRegion", frame.id);
			}
		}
	});

	test("relationship shows through names, not stated feelings", () => {
		for (const frame of byIntent("aboutPartner")) {
			const slots = slotsOf(frame.text);
			if (frame.tone === "warm" && frame.part === "lead") {
				assert.include(slots, "partnerGmFirst", frame.id);
			}
			if (frame.tone === "neutral" && frame.part === "lead") {
				assert.include(slots, "partnerRegion", frame.id);
			}
			if (frame.tone === "cold") {
				const named = slots.filter((slot) => PARTNER_SLOTS.includes(slot));
				assert.deepEqual(named, [], frame.id);
				const words = wordCount(expandFrame(frame.text, longest, NAMED_FACTS));
				assert.isAtMost(words, MAX_COLD_WORDS, frame.id);
			}
		}
	});

	test("aftermath frames are occasion independent and name the aftermath in leads", () => {
		for (const frame of byIntent("aftermath")) {
			assert.sameMembers(frame.occasions, [...OCCASIONS], frame.id);
			if (frame.part === "lead") {
				assert.include(slotsOf(frame.text), "aftermath", frame.id);
			}
		}
	});

	test("lowercase slots never start a sentence", () => {
		for (const frame of QUOTE_FRAMES) {
			for (const slot of LOWERCASE_SLOTS) {
				const opening = new RegExp(String.raw`(?:^|[.]\s+|\[|\|)\{${slot}\}`);
				assert.notMatch(frame.text, opening, `${frame.id} ${slot}`);
			}
		}
	});

	test("no number-sensitive verb follows a room or an aftermath", () => {
		const sentinels = { positionRoom: "ROOM", aftermath: "AFTERMATH" };
		for (const frame of QUOTE_FRAMES) {
			for (const makePick of optionPickers(frame.text)) {
				const text = expandFrame(frame.text, makePick(), sentinels);
				for (const sentinel of Object.values(sentinels)) {
					for (const part of text.split(sentinel).slice(1)) {
						assert.notMatch(part, NUMBER_SENSITIVE_VERB, `${frame.id} ${text}`);
					}
				}
			}
		}
	});

	test("a position name never follows an article or at", () => {
		for (const frame of QUOTE_FRAMES) {
			assert.notMatch(frame.text, /\b(?:a|an|at)\s+{positionname}/i, frame.id);
		}
	});

	test("player groups go through the guys slot, and sparingly", () => {
		const withSlot = QUOTE_FRAMES.filter((frame) =>
			frame.text.includes("{guys}"),
		);
		assert.isAtLeast(withSlot.length, 1);
		assert.isAtMost(withSlot.length, MAX_GUYS_SLOTS);
		for (const frame of QUOTE_FRAMES) {
			const literal = frame.text.replaceAll("{guys}", "");
			assert.notMatch(literal, /(?<!\byou )\bguys\b/i, frame.id);
			assert.notMatch(literal, /\bguy\b/i, frame.id);
		}
	});

	test("no frame carries a literal pronoun", () => {
		for (const frame of QUOTE_FRAMES) {
			assert.deepEqual(lintFrame(frame.text), [], frame.id);
		}
	});

	test("frame ids are unique", () => {
		const ids = QUOTE_FRAMES.map((frame) => frame.id);
		assert.strictEqual(new Set(ids).size, ids.length);
	});

	test("lead frames carry a slot and every slot is one its contract supplies", () => {
		for (const frame of QUOTE_FRAMES) {
			if (frame.part === "lead") {
				assert.isAbove(factSlotsOf(frame.text).length, 0, frame.id);
			}
			const contracts =
				frame.intent === "aftermath"
					? [AFTERMATH_FACTS]
					: frame.occasions.map((occasion) => OCCASION_FACTS[occasion]);
			for (const slot of slotsOf(frame.text)) {
				assert.include(QUOTE_FACT_KEYS, slot, frame.id);
				for (const contract of contracts) {
					assert.include(contract, slot, frame.id);
				}
			}
		}
	});

	test("alternations are flat, slot free and have at least two options", () => {
		for (const frame of QUOTE_FRAMES) {
			const outside = frame.text.replace(/\[[^[\]{}]*]/g, "");
			assert.notMatch(outside, /[[\]|]/, frame.id);
			for (const match of frame.text.matchAll(/\[([^\]]*)]/g)) {
				assert.isAbove(match[1]!.split("|").length, 1, frame.id);
			}
		}
	});

	test("frames avoid semicolons, exclamation marks and colons", () => {
		for (const frame of QUOTE_FRAMES) {
			assert.notMatch(frame.text, /[!:;]/, frame.id);
		}
	});
});

describe("positions", () => {
	test("every football position has a spoken name per gender and a room", () => {
		assert.sameMembers(
			Object.keys(POSITION_SPEECH),
			Object.keys(POSITION_GROUP),
		);
		for (const speech of Object.values(POSITION_SPEECH)) {
			assert.match(speech.name.male, /^[a-z][ a-z]+$/);
			assert.match(speech.name.female, /^[a-z][ a-z]+$/);
			assert.match(speech.room, /^[a-z][ a-z]+$/);
		}
	});

	test("positionFacts fills both slots and skips unknown positions", () => {
		assert.deepEqual(positionFacts("S", "male"), {
			positionName: "safety",
			positionRoom: "safeties",
		});
		assert.deepEqual(positionFacts("XX", "female"), {});
	});

	test("linemen are line players in women's leagues", () => {
		assert.deepEqual(positionFacts("OL", "male"), {
			positionName: "offensive lineman",
			positionRoom: "offensive line",
		});
		assert.deepEqual(positionFacts("OL", "female"), {
			positionName: "offensive line player",
			positionRoom: "offensive line",
		});
		assert.strictEqual(
			positionFacts("DL", "female").positionName,
			"defensive line player",
		);
		for (const speech of Object.values(POSITION_SPEECH)) {
			assert.notMatch(speech.name.female, /\bman\b|men\b/);
		}
	});
});

describe("roundFacts", () => {
	test("pairs the round with its article", () => {
		assert.deepEqual(roundFacts("first"), {
			round: "first",
			aRound: "a first",
		});
		assert.deepEqual(roundFacts("eighth"), {
			round: "eighth",
			aRound: "an eighth",
		});
		assert.strictEqual(roundFacts("eleventh").aRound, "an eleventh");
	});

	test("every occasion with a position also supplies its spoken forms", () => {
		for (const occasion of OCCASIONS) {
			if (OCCASION_FACTS[occasion].includes("position")) {
				for (const key of POSITION_FACTS) {
					assert.include(OCCASION_FACTS[occasion], key, occasion);
				}
			}
		}
	});
});
