import type { QuoteFactKey } from "./frames/schema.ts";

const BANNED_WORDS: readonly string[] = [
	"testament",
	"delve",
	"journey",
	"elevate",
	"synergy",
	"game-changer",
	"tapestry",
	"unwavering",
	"delves",
	"journeyed",
	"elevates",
	"elevated",
	"synergies",
	"seamless",
	"pivotal",
	"landscape",
	"realm",
	"robust",
	"leverage",
	"holistic",
	"transformative",
	"paradigm",
	"navigate",
	"foster",
	"crucial",
	"vibrant",
	"intricate",
	"meticulous",
	"embark",
	"underscore",
];

export type LintIssue =
	| "bannedWord"
	| "emDash"
	| "question"
	| "noFact"
	| "longSentence"
	| "unfilledSlot"
	| "literalPronoun"
	| "sloppyStructure";

const MAX_SENTENCE_WORDS = 35;
const DASH = /[\u2013\u2014]|--/;
const SLOT_MARK = /[[\]{|}]/;
const SENTENCE_END = /[!.?]+(?:\s+|$)/;
const ALTERNATION = /\[([^[\]]*)]/g;
const SLOT = /{(\w+)}/g;
const LITERAL_PRONOUN = /\b(?:he|him|his|himself|she|her|hers|herself)\b/i;
const REGEX_SPECIAL = /[$()*+.?[\\\]^{|}]/g;
const SUFFIXES = "(?:s|es|d|ed|ing|ion|ions|ly|ful|ness)?";
const SILENT_E_SUFFIXES = "(?:ing|ion|ions)";
const BANNED_VARIANTS: readonly string[] = [
	"game changer",
	"gamechanger",
	"synergistic",
];

const escapeRegex = (value: string) =>
	value.replace(REGEX_SPECIAL, String.raw`\$&`);

const wholeWord = (pattern: string, flags = "") =>
	new RegExp(String.raw`(?<!\w)${pattern}(?!\w)`, flags);

// A banned word ending in a silent e also drops it before -ing and -ion, so
// "elevating" and "navigation" are caught without matching "elevator". One
// ending in y also takes -ies, as in "tapestries".
const stemForms = (word: string) => {
	const stem = escapeRegex(word.slice(0, -1));
	if (word.endsWith("e")) {
		return [`${stem}${SILENT_E_SUFFIXES}`];
	}
	return word.endsWith("y") ? [`${stem}ies`] : [];
};

const bannedForms = (word: string) => [
	`${escapeRegex(word)}${SUFFIXES}`,
	...stemForms(word),
];

const BANNED = wholeWord(
	`(?:${[...BANNED_WORDS, ...BANNED_VARIANTS].flatMap(bannedForms).join("|")})`,
	"i",
);

const factPattern = (value: string, flags = "") =>
	wholeWord(escapeRegex(value), flags);

const withoutFacts = (text: string, factValues: readonly string[]) =>
	factValues
		.filter((value) => value !== "")
		.reduce((rest, value) => rest.replace(factPattern(value, "g"), " "), text);

const hasBannedWord = (text: string) => BANNED.test(text);

const SLOP_PHRASES: readonly string[] = [
	"speaks volumes",
	"great question",
	"culture of excellence",
	"sustained success",
	"sustainable winner",
	"positions us",
	"thrilled and excited",
	"excited and thrilled",
	"while there are challenges",
	"challenges and opportunities",
	"has the potential to",
	"have the potential to",
	"the decision was made",
	"this city deserves",
	"what does this mean for",
	"moreover",
	"furthermore",
	"additionally",
	"indeed",
	"we honor",
	"reflected deeply",
	"we remain focused",
	"every opportunity to",
	"best for the organization",
	"our dna",
	"at its core",
	"it's worth noting",
];

const APOSTROPHE = "['’]";

// A summed list ("the depth, the age, the contracts, all of that") is the
// abstract triplet in a disguise the three-item regex misses.
const SUMMED_LIST =
	/\b(?:the(?: ['a-z-]+){1,2}, ){3}(?:and )?(?:al{2} (?:of )?that|everything|the whole thing)\b/i;

const SLOP_PATTERNS: readonly RegExp[] = [
	SUMMED_LIST,
	new RegExp(
		String.raw`\b(?:not|isn${APOSTROPHE}t|wasn${APOSTROPHE}t|aren${APOSTROPHE}t) just\b[^.]*?[.,]\s*(?:it${APOSTROPHE}s|it is|that${APOSTROPHE}s|this is|but)\b`,
		"i",
	),
	/\bnot only\b/i,
	new RegExp(
		String.raw`\b(?:(?:this|it|that) (?:isn${APOSTROPHE}t|is not|wasn${APOSTROPHE}t|was not)|(?:it|that)${APOSTROPHE}s not|this is not) about\b[^.]*?[.,]\s*(?:it|this|that)(?:${APOSTROPHE}s| is| was) about\b`,
		"i",
	),
	/(?:^|[!.?]\s+)(?:ultimately|moving forward),/i,
	new RegExp(
		String.raw`\bat the end of the day, it${APOSTROPHE}s about\b`,
		"i",
	),
	wholeWord(`(?:${SLOP_PHRASES.map(escapeRegex).join("|")})`, "i"),
];

const SENTENCES = /[^!.?]+/g;
const LEADING_MARKER =
	/^\s*(?:(?:yeah|yes|no|look|well|so|now|okay|listen|again|honestly|sure|and|but)\b,?\s*)+/i;
const LIST_ITEMS =
	/(['a-z]+(?: ['a-z]+)?), (['a-z]+(?: ['a-z]+)?),? and (['a-z]+(?: ['a-z]+)?)/gi;
const ABSTRACT_SUFFIX = /(?:ness|ity|tion|sion|ment|ance|ence|ship|ism|tude)$/;
const MIN_SUFFIXED_LENGTH = 6;
const MIN_ABSTRACT_ITEMS = 2;
const ABSTRACT_NOUNS: ReadonlySet<string> = new Set([
	"grit",
	"heart",
	"passion",
	"character",
	"culture",
	"vision",
	"energy",
	"effort",
	"belief",
	"trust",
	"hunger",
	"drive",
	"focus",
	"legacy",
	"identity",
	"mindset",
	"swagger",
	"attitude",
	"intangibles",
	"poise",
	"pride",
	"will",
	"ethic",
	"desire",
]);
const CONCRETE_NOUNS: ReadonlySet<string> = new Set([
	"position",
	"rotation",
	"formation",
	"competition",
	"compensation",
	"option",
	"equipment",
	"payment",
]);
const OPEN_ENDED = /^so (?:on|forth)$/i;

const headWord = (item: string) => item.toLowerCase().split(" ").at(-1)!;
const firstWord = (item: string) => item.toLowerCase().split(" ")[0]!;

const isAbstract = (word: string) =>
	!CONCRETE_NOUNS.has(word) &&
	(ABSTRACT_NOUNS.has(word) ||
		(word.length >= MIN_SUFFIXED_LENGTH && ABSTRACT_SUFFIX.test(word)));

// The guide bans triplets of abstract nouns, not lists. Concrete lists, items
// that repeat their first word and lists that trail off in "so on" are speech.
const isAbstractTriplet = (items: readonly string[]) =>
	!OPEN_ENDED.test(items.at(-1)!) &&
	new Set(items.map(firstWord)).size === items.length &&
	items.map(headWord).filter(isAbstract).length >= MIN_ABSTRACT_ITEMS;

const hasAbstractTriplet = (text: string) =>
	(text.match(SENTENCES) ?? [])
		.map((sentence) => sentence.replace(LEADING_MARKER, ""))
		.some((sentence) =>
			[...sentence.matchAll(LIST_ITEMS)].some((match) =>
				isAbstractTriplet(match.slice(1, 4)),
			),
		);

const hasSloppyStructure = (text: string) =>
	SLOP_PATTERNS.some((pattern) => pattern.test(text)) ||
	hasAbstractTriplet(text);

const hasLongSentence = (text: string) =>
	text
		.split(SENTENCE_END)
		.some(
			(sentence) =>
				sentence.trim().split(/\s+/).filter(Boolean).length >
				MAX_SENTENCE_WORDS,
		);

const hasFact = (text: string, factValues: readonly string[]) =>
	factValues.some((value) => value !== "" && factPattern(value).test(text));

export const lintQuote = (
	text: string,
	factValues: readonly string[],
): LintIssue[] => {
	const checks: [LintIssue, boolean][] = [
		["bannedWord", hasBannedWord(withoutFacts(text, factValues))],
		["emDash", DASH.test(text)],
		["question", text.includes("?")],
		["noFact", !hasFact(text, factValues)],
		["longSentence", hasLongSentence(text)],
		["unfilledSlot", SLOT_MARK.test(text)],
		["sloppyStructure", hasSloppyStructure(text)],
	];
	return checks.filter(([, failed]) => failed).map(([issue]) => issue);
};

const isFactKey = (
	key: string,
	facts: Partial<Record<QuoteFactKey, string>>,
): key is QuoteFactKey => Object.hasOwn(facts, key);

export const expandFrame = (
	text: string,
	pick: (options: readonly string[]) => string,
	facts: Partial<Record<QuoteFactKey, string>>,
): string =>
	text
		.replace(ALTERNATION, (_, body: string) => pick(body.split("|")))
		.replace(SLOT, (match, key: string) =>
			isFactKey(key, facts) ? (facts[key] ?? match) : match,
		);

export const lintFrame = (text: string): LintIssue[] =>
	LITERAL_PRONOUN.test(text.replace(SLOT, "")) ? ["literalPronoun"] : [];
