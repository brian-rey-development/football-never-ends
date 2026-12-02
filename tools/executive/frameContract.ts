import {
	GENDERED_KEYS,
	type QuoteFactKey,
	type QuoteFrame,
} from "../../src/worker/core/executive/text/quotes/frames/schema.ts";
import { expandFrame } from "../../src/worker/core/executive/text/quotes/lint.ts";

type Row = Record<string, unknown>;

export type PoolId = { occasion: string; intent: string };

const GENDERED: ReadonlySet<string> = new Set(GENDERED_KEYS);
const SLOT = /{(\w+)}/g;
const ALTERNATION = /\[([^[\]]*)]/g;
const SENTENCE_END = /[!.?]+(?:\s+|$)/;
const PARTNER_SLOTS = [
	"partnerRegion",
	"partnerGmFirst",
	"partnerGmLast",
	"priorDeals",
];
const MAX_COLD_WORDS = 12;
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
const PREMISE_ANYWHERE =
	/that's not (?:what happened|correct|right|accurate)|assumption in there|aren't (?:right|accurate)|not what you're hearing/i;
const PREMISE_OPENER = /^(?:That's not|There's an assumption)/;
const SEASON_COMPARISON = "from {recordLastSeason} to {record}";
// The texts of TICS in voice.ts, which a test keeps in step. This module is
// loaded by the import tool, so it cannot import the game.
export const TIC_WORDS: readonly string[] = [
	"You know",
	"I mean",
	"Trust me",
	"Listen",
	"See",
	"Now",
	"Thing is",
	"Obviously",
	"Clearly",
	"Of course",
	"Basically",
	"Personally",
	"Realistically",
	"Mind you",
	"In fairness",
	"Granted",
	"Frankly",
	"Candidly",
	"Truthfully",
	"Straight up",
	"Truth is",
	"Bottom line",
	"Point is",
	"Short version",
	"Overall",
	"Net-net",
];
// The game places a GM's tic in a sentence that none of these block, so a
// fragment whose sentences all hit one leaves the tic nowhere to go. These
// mirror takesTic in quotes/tics.ts.
const MARKERS = [
	"honestly",
	"to be honest",
	"look",
	"well",
	"yeah",
	"yes",
	"no",
	"so",
	"okay",
	"again",
	"sure",
	"and",
	"but",
	"like I said",
];
const DISCOURSE_MARKER = new RegExp(
	String.raw`^(?:${[...MARKERS, ...TIC_WORDS].join("|")})\b`,
	"i",
);
const INNER_FILLER = new RegExp(
	String.raw`\b(?:honestly|to be honest|${TIC_WORDS.join("|")})\b|, (?:look|well),`,
	"i",
);
const CONCESSION =
	/\b(?:on me|my fault|me first|my mistake|i was wrong|we were wrong|got (?:it|that|this) wrong|blame|belongs to|my sheet|didn't land|didn't work)\b/i;
const TALK_TAG =
	/\b(?:that's all|that's about it|that's it|that's the whole thing|end of story|nothing more to it|where it ends|all i've got|all i'll say|leave it there|leave it at that|more to say|more to tell|from me)\b/i;
const RESTART = /\b(\w+(?: \w+){0,2}), \1\b/i;
const TIC_BLOCKERS = [
	DISCOURSE_MARKER,
	INNER_FILLER,
	CONCESSION,
	TALK_TAG,
	RESTART,
];
const COUNT_VALUES: Partial<Record<QuoteFactKey, string>> = {
	playerName: "Dayo Okafor",
	positionName: "offensive lineman",
	positionRoom: "offensive line",
	aftermath: "the knee injury",
};

export const slotsOf = (text: string) =>
	[...text.matchAll(SLOT)].map((match) => match[1]!);

export const factSlotsOf = (text: string) =>
	slotsOf(text).filter((slot) => !GENDERED.has(slot));

export const variants = (text: string) => {
	const count = Math.max(
		1,
		...[...text.matchAll(ALTERNATION)].map((m) => m[1]!.split("|").length),
	);
	return Array.from({ length: count }, (_, k) =>
		text.replace(ALTERNATION, (_, body: string) => {
			const options = body.split("|");
			return options[Math.min(k, options.length - 1)]!;
		}),
	);
};

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

const longestWords = (text: string) =>
	wordCount(
		expandFrame(
			text,
			(options) =>
				options.reduce((best, o) => (o.length > best.length ? o : best)),
			COUNT_VALUES,
		),
	);

const sentencesOf = (text: string) =>
	text.split(SENTENCE_END).filter((sentence) => sentence.trim() !== "");

const leadIssues = (row: Row, text: string, pool: PoolId) => [
	...(row["part"] === "lead" && factSlotsOf(text).length === 0
		? ["a lead needs a fact slot, a pronoun or {guys} alone does not count"]
		: []),
	...(row["part"] === "lead" &&
	pool.intent === "aftermath" &&
	!slotsOf(text).includes("aftermath")
		? ["an aftermath lead must name {aftermath}"]
		: []),
];

const partnerIssues = (row: Row, text: string) => {
	const slots = slotsOf(text);
	const lead = row["part"] === "lead";
	if (row["tone"] === "warm" && lead && !slots.includes("partnerGmFirst")) {
		return ["a warm partner lead names {partnerGmFirst}"];
	}
	if (row["tone"] === "neutral" && lead && !slots.includes("partnerRegion")) {
		return ["a neutral partner lead names {partnerRegion}"];
	}
	if (row["tone"] !== "cold") {
		return [];
	}
	return [
		...(slots.some((slot) => PARTNER_SLOTS.includes(slot))
			? ["a cold partner fragment names no partner slot"]
			: []),
		...(longestWords(text) > MAX_COLD_WORDS
			? [`a cold partner fragment runs ${MAX_COLD_WORDS} words at most`]
			: []),
	];
};

const verbIssues = (text: string) => {
	const sentinels = { positionRoom: "ROOM", aftermath: "AFTERMATH" };
	return variants(text)
		.flatMap((variant) => {
			const filled = expandFrame(variant, (options) => options[0]!, sentinels);
			return Object.values(sentinels).flatMap((sentinel) =>
				filled.split(sentinel).slice(1),
			);
		})
		.some((rest) => NUMBER_SENSITIVE_VERB.test(rest))
		? ["no is, was or has right after {positionRoom} or {aftermath}"]
		: [];
};

const premiseIssues = (row: Row, text: string) =>
	PREMISE_ANYWHERE.test(text) &&
	!(
		row["part"] === "lead" &&
		row["candid"] === false &&
		PREMISE_OPENER.test(text)
	)
		? [
				"a premise correction is a guarded lead opening That's not or There's an assumption",
			]
		: [];

const compareIssues = (row: Row, text: string) =>
	text.includes(SEASON_COMPARISON) &&
	!(Array.isArray(row["requires"]) && row["requires"].includes("recordChanged"))
		? ["comparing two seasons needs requires recordChanged"]
		: [];

const lowercaseIssues = (text: string) =>
	LOWERCASE_SLOTS.filter((slot) =>
		new RegExp(String.raw`(?:^|[.]\s+|\[|\|)\{${slot}\}`).test(text),
	).map((slot) => `{${slot}} is lowercase and cannot start a sentence`);

const CURLY = /[\u2018\u2019\u201C\u201D]/;

const quoteIssues = (text: string) =>
	CURLY.test(text) ? ["use straight quotes and apostrophes only"] : [];

export const contractRowIssues = (row: Row, text: string, pool: PoolId) => [
	...quoteIssues(text),
	...leadIssues(row, text, pool),
	...(pool.intent === "aboutPartner" ? partnerIssues(row, text) : []),
	...verbIssues(text),
	...premiseIssues(row, text),
	...compareIssues(row, text),
	...lowercaseIssues(text),
];

const PLAYER_CORE = [
	"playerName",
	"playerLastName",
	"position",
	"positionName",
	"positionRoom",
];

const coreFacts = (pool: PoolId): readonly string[] => {
	if (pool.intent === "aftermath") {
		return ["aftermath", "playerName", "playerLastName"];
	}
	if (pool.intent === "aboutPartner") {
		return [...PLAYER_CORE, "round", "partnerRegion", "partnerGmFirst"];
	}
	return pool.occasion === "tradeDeadline" || pool.occasion === "seasonEnd"
		? ["record"]
		: [...PLAYER_CORE, ...(pool.occasion === "signing" ? [] : ["round"])];
};

const startingLeads = (frames: readonly QuoteFrame[], pool: PoolId) => {
	const core = coreFacts(pool);
	return frames.filter((frame) => {
		const facts = factSlotsOf(frame.text);
		return (
			frame.part === "lead" &&
			facts.length > 0 &&
			facts.every((slot) => core.includes(slot))
		);
	});
};

const leadGroupIssues = (
	frames: readonly QuoteFrame[],
	pool: PoolId,
	label: string,
) =>
	[true, false].flatMap((candid) =>
		startingLeads(
			frames.filter((frame) => frame.candid === candid),
			pool,
		).length >= 2
			? []
			: [
					`${label} needs 2 ${candid ? "candid" : "guarded"} leads whose only fact slots are ${coreFacts(pool).join(", ")}`,
				],
	);

const MIN_PER_TONE = 8;

const toneIssues = (frames: readonly QuoteFrame[], pool: PoolId) =>
	(["warm", "neutral", "cold"] as const).flatMap((tone) => {
		const group = frames.filter((frame) => frame.tone === tone);
		return [
			...(group.length >= MIN_PER_TONE
				? []
				: [`needs ${MIN_PER_TONE} ${tone} fragments, has ${group.length}`]),
			...leadGroupIssues(group, pool, tone),
		];
	});

const MIN_TAGGED_SHARE = 0.8;
const MIN_SIDE_SHARE = 0.25;

const bluntnessIssues = (frames: readonly QuoteFrame[]) => {
	const count = (side: string) =>
		frames.filter((frame) => frame.bluntness === side).length;
	const tagged = count("blunt") + count("diplomatic");
	return [
		...(tagged >= frames.length * MIN_TAGGED_SHARE
			? []
			: [`tag bluntness on at least 80% of fragments, ${tagged} are tagged`]),
		...["blunt", "diplomatic"]
			.filter((side) => count(side) < frames.length * MIN_SIDE_SHARE)
			.map((side) => `at least 25% of fragments are ${side}`),
	];
};

const leanIssues = (frames: readonly QuoteFrame[]) =>
	(["gambler", "opportunist"] as const)
		.filter((name) => !frames.some((frame) => frame.lean?.includes(name)))
		.map((name) => `no fragment leans ${name}`);

const DEFLECTIONS: Record<string, RegExp> = {
	storyDeferral: /\bthere's a story\b|tell you (?:some other|another) time/i,
	ownerOrCoachHandoff:
		/\bownership\b|\bowner\b|coaches' (?:call|question)|question for the coaches|coordinators' call|ask (?:our|the) coach/i,
	hypotheticalRefusal: /hypothetical|a lot of ifs|what-ifs/i,
	premiseCorrection: PREMISE_ANYWHERE,
};

const deflectionIssues = (frames: readonly QuoteFrame[]) =>
	Object.entries(DEFLECTIONS)
		.filter(([, pattern]) => !frames.some((frame) => pattern.test(frame.text)))
		.map(([kind]) => `a dodge batch needs a ${kind} fragment`);

const MAX_GUYS_ROWS = 1;
const MAX_GRADE_ROWS = 2;
const MAX_AFTER_AFTERMATH_ROWS = 5;
const AFTER_AFTERMATH = /\bafter {aftermath}/i;
const MAX_TIC_PROOF_SHARE = 0.2;
const MAX_JOINT_SHARE = 0.17;
const JOINTS = [", and ", ", but ", ", because "] as const;

const firstJoint = (sentence: string) =>
	JOINTS.map((joint) => [joint, sentence.indexOf(joint)] as const)
		.filter(([, at]) => at >= 0)
		.sort(([, a], [, b]) => a - b)[0]?.[0];

const jointIssues = (frames: readonly QuoteFrame[]) => {
	const sentences = frames.flatMap((frame) =>
		sentencesOf(variants(frame.text)[0]!),
	);
	const firsts = sentences.map(firstJoint);
	return JOINTS.filter(
		(joint) =>
			firsts.filter((first) => first === joint).length >
			sentences.length * MAX_JOINT_SHARE,
	).map(
		(joint) =>
			`more than 17% of sentences hinge on "${joint.trim()}", vary the joints`,
	);
};

const capIssues = (frames: readonly QuoteFrame[]) => {
	const count = (test: (frame: QuoteFrame) => boolean) =>
		frames.filter(test).length;
	return [
		...(count((f) => f.text.includes("{guys}")) > MAX_GUYS_ROWS
			? [`{guys} in at most ${MAX_GUYS_ROWS} fragment`]
			: []),
		...(count((f) => f.topic === "grade") > MAX_GRADE_ROWS
			? [`topic grade on at most ${MAX_GRADE_ROWS} fragments`]
			: []),
		...(count((f) => AFTER_AFTERMATH.test(f.text)) > MAX_AFTER_AFTERMATH_ROWS
			? [
					`"after {aftermath}" in at most ${MAX_AFTER_AFTERMATH_ROWS} fragments, vary with "when {aftermath} came up", "everything {aftermath} cost us", "in the wake of {aftermath}"`,
				]
			: []),
	];
};

const isTicProof = (frame: QuoteFrame) =>
	frame.topic === "grade" ||
	sentencesOf(variants(frame.text)[0]!).every((sentence) =>
		TIC_BLOCKERS.some((blocker) => blocker.test(sentence)),
	);

const ticIssues = (frames: readonly QuoteFrame[]) =>
	frames.filter(isTicProof).length > frames.length * MAX_TIC_PROOF_SHARE
		? [
				"too many fragments leave a GM's verbal tic no sentence to land in, cut the words now, see, overall, granted, clearly, obviously, personally, honestly, the openers Well, So, And, Look and the restart habit",
			]
		: [];

const pronounIssues = (frames: readonly QuoteFrame[], pool: PoolId) =>
	pool.occasion === "draftNight" &&
	!frames.some((frame) => frame.text.includes("{His}"))
		? ["a draftNight batch needs {His} in at least one fragment"]
		: [];

const occasionIssues = (frames: readonly QuoteFrame[], pool: PoolId) => [
	...leadGroupIssues(frames, pool, "the pool"),
	...leanIssues(frames),
	...(pool.intent === "dodge" ? deflectionIssues(frames) : []),
	...pronounIssues(frames, pool),
];

export const poolContractIssues = (
	frames: readonly QuoteFrame[],
	pool: PoolId,
): string[] => {
	const toned = pool.intent === "aboutPartner" || pool.intent === "aftermath";
	return [
		...(toned ? toneIssues(frames, pool) : occasionIssues(frames, pool)),
		...bluntnessIssues(frames),
		...jointIssues(frames),
		...capIssues(frames),
		...ticIssues(frames),
	];
};
