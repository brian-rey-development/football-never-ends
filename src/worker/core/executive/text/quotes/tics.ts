import { TICS, type Tic, type TicPlace } from "../voice.ts";
import type { QuoteTopic } from "./frames/schema.ts";
import { lowerFirst, SUBJECT_START, wordCount } from "./render.ts";

export type TicPart = { text: string; topic?: QuoteTopic };

export type Spot = { part: number; sentence: number };

type Placement = { place: TicPlace; spot: Spot };

const MIN_LEAD_IN_WORDS = 6;
const MIN_MID_PREFIX_WORDS = 4;
const MAX_CONCLUSION_WORDS = 28;
const MIN_CONCLUSION_SENTENCES = 2;
const MIN_TRAILING_WORDS = 6;
const TRAILING_END = /[\da-z}]\.$/i;
const SENTENCE_BREAK = /(?<=[!.?])\s+/;
const MID_JOINT = /, (and|but|so|because) /g;
// A mid tic goes only where a full clause follows the joint ("and, clearly,
// we'll"), because in front of a fragment it reads as a stumble ("and,
// clearly, smart busy").
const CLAUSE_SUBJECT =
	/^(?:i|i'm|i'd|i'll|i've|we|we're|we'll|we've|we'd|they|they're|they'll|they've|you|you're|you'll|he|she|he's|she's|it|it's|that's|there's|nobody|everybody|somebody)\b|^{he}(?=\s)/i;
const FILLERS = ["honestly", "to be honest", "look", "well"];
const MARKERS = [
	...FILLERS,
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
const TIC_TEXTS = TICS.map((tic) => tic.text);
const DISCOURSE_MARKER = new RegExp(
	String.raw`^(?:${[...MARKERS, ...TIC_TEXTS].join("|")})\b`,
	"i",
);
const INNER_FILLER = new RegExp(
	String.raw`\b(?:${[...FILLERS.slice(0, 2), ...TIC_TEXTS].join("|")})\b|, (?:look|well),`,
	"i",
);
const TALK_TAG =
	/\b(?:that's all|that's about it|that's it|that's the whole thing|end of story|nothing more to it|where it ends|all i've got|all i'll say|leave it there|leave it at that|more to say|more to tell|from me)\b/i;

// An opener is an interjection, so it fronts any answer except one that opens
// on a command ("Listen, put on the tape"), a day word ("Listen, today"),
// which reads as a stage direction, or a dropped subject ("Now, told the
// players"), where the tic leaves the verb hanging.
const NO_OPENER =
	/^(?:put|watch|ask|look|go|check|call|don't|let's|[a-z]{2,}day\b|[a-z]+ed\b|told|got|sat|took|made|spent|heard|knew|thought|said|brought|kept|found|went|saw|gave|met|spoke|ran|won|lost)\b/i;

// A tic in front of a concession or of blame turns ownership into a shrug
// ("Obviously, 0-17 belongs to everybody, me first").
const CONCESSION =
	/\b(?:on me|my fault|me first|my mistake|i was wrong|we were wrong|got (?:it|that|this) wrong|blame|belongs to|my sheet|didn't land|didn't work)\b/i;

// A sentence that already stumbles ("you can, you can") has its disfluency,
// and a tic on top of it reads as a stutter.
const RESTART = /\b(\w+(?: \w+){0,2}), \1\b/i;

const sentencesOf = (text: string) => text.split(SENTENCE_BREAK);

const takesTic = (sentence: string, part: TicPart) =>
	part.topic !== "grade" &&
	!DISCOURSE_MARKER.test(sentence) &&
	!INNER_FILLER.test(sentence) &&
	!CONCESSION.test(sentence) &&
	!TALK_TAG.test(sentence) &&
	!RESTART.test(sentence);

const midCut = (sentence: string) =>
	[...sentence.matchAll(MID_JOINT)].find(
		(match) =>
			wordCount(sentence.slice(0, match.index)) >= MIN_MID_PREFIX_WORDS &&
			CLAUSE_SUBJECT.test(sentence.slice(match.index + match[0].length)),
	);

const FITS: Record<TicPlace, (sentence: string) => boolean> = {
	opener: (sentence) => !NO_OPENER.test(sentence),
	leadIn: (sentence) =>
		SUBJECT_START.test(sentence) && wordCount(sentence) >= MIN_LEAD_IN_WORDS,
	mid: (sentence) => midCut(sentence) !== undefined,
	trailing: (sentence) =>
		wordCount(sentence) >= MIN_TRAILING_WORDS && TRAILING_END.test(sentence),
	conclusion: (sentence) =>
		!TALK_TAG.test(sentence) && wordCount(sentence) <= MAX_CONCLUSION_WORDS,
};

const allSpots = (parts: readonly TicPart[]) =>
	parts.flatMap((part, i) =>
		sentencesOf(part.text).map((_, j): Spot => ({ part: i, sentence: j })),
	);

// An opener only starts the answer, and a conclusion marker only starts the
// last sentence of an answer with two or more.
const candidateSpots = (place: TicPlace, parts: readonly TicPart[]) => {
	const spots = allSpots(parts);
	if (place === "opener") {
		return spots.slice(0, 1);
	}
	if (place === "conclusion") {
		return spots.length >= MIN_CONCLUSION_SENTENCES ? spots.slice(-1) : [];
	}
	return spots;
};

const sentenceAt = (parts: readonly TicPart[], spot: Spot) =>
	sentencesOf(parts[spot.part]!.text)[spot.sentence]!;

const placements = (
	tic: Tic,
	parts: readonly TicPart[],
	taken: readonly Spot[],
) =>
	tic.places.flatMap((place) =>
		candidateSpots(place, parts)
			.filter((spot) => !taken.some((t) => t.part === spot.part))
			.filter((spot) => {
				const sentence = sentenceAt(parts, spot);
				return takesTic(sentence, parts[spot.part]!) && FITS[place](sentence);
			})
			.map((spot): Placement => ({ place, spot })),
	);

const withMidTic = (sentence: string, tic: Tic) => {
	const cut = midCut(sentence)!;
	const end = cut.index + cut[0].length;
	return `${sentence.slice(0, cut.index)}, ${cut[1]}, ${lowerFirst(tic.text)}, ${sentence.slice(end)}`;
};

const withTrailingTic = (sentence: string, tic: Tic) =>
	`${sentence.slice(0, -1)}, ${lowerFirst(tic.text)}.`;

const withTic = (sentence: string, place: TicPlace, tic: Tic) => {
	if (place === "mid") {
		return withMidTic(sentence, tic);
	}
	return place === "trailing"
		? withTrailingTic(sentence, tic)
		: `${tic.text}, ${lowerFirst(sentence)}`;
};

const rewrite = (
	parts: readonly TicPart[],
	{ place, spot }: Placement,
	tic: Tic,
) =>
	parts.map((part, i) => {
		if (i !== spot.part) {
			return part;
		}
		const sentences = sentencesOf(part.text).map((sentence, j) =>
			j === spot.sentence ? withTic(sentence, place, tic) : sentence,
		);
		return { ...part, text: sentences.join(" ") };
	});

export type PlacedTic = { parts: TicPart[]; spot: Spot; opens: boolean };

type Option = { choice: Placement; parts: TicPart[] };

// A tic that starts the first sentence of the answer is what a listener hears
// as "he opens with it", whether it came as an opener or as a lead-in.
const opensAnswer = ({ place, spot }: Placement) =>
	(place === "opener" || place === "leadIn") &&
	spot.part === 0 &&
	spot.sentence === 0;

// The form is drawn first and the spot second, so a tic that fits the front
// of a sentence, a mid aside and a trailing qualifier does each about as
// often instead of always taking whichever form has the most spots. An
// opener and a lead-in are both the front of a sentence.
const formOf = ({ place }: Placement) =>
	place === "opener" || place === "leadIn" ? "front" : place;

const drawOption = (options: readonly Option[], rng: () => number) => {
	const forms = [...new Set(options.map(({ choice }) => formOf(choice)))];
	const form = forms[Math.floor(rng() * forms.length)];
	const ofForm = options.filter(({ choice }) => formOf(choice) === form);
	return ofForm[Math.floor(rng() * ofForm.length)];
};

// Candor tics ("frankly", "truth is") only go on a line the GM means, and a
// second tic in one quote goes in another part. A spot whose rewritten part
// the caller rejects (a sentence pushed past the length cap) gives way to
// the next one instead of dropping the tic. A tic that opened the GM's last
// quote does not open this one, so it moves to another place.
export const placeTic = (
	tic: Tic,
	parts: readonly TicPart[],
	candid: boolean,
	rng: () => number,
	taken: readonly Spot[] = [],
	accept: (text: string) => boolean = () => true,
	openedLast = false,
): PlacedTic | undefined => {
	if (tic.candor === true && !candid) {
		return undefined;
	}
	const options = placements(tic, parts, taken)
		.filter((choice) => !(openedLast && opensAnswer(choice)))
		.map((choice) => ({ choice, parts: rewrite(parts, choice, tic) }))
		.filter(({ choice, parts: next }) => accept(next[choice.spot.part]!.text));
	const pick = drawOption(options, rng);
	return pick === undefined
		? undefined
		: {
				parts: pick.parts,
				spot: pick.choice.spot,
				opens: opensAnswer(pick.choice),
			};
};

export const endsOnTalkTag = (text: string) =>
	TALK_TAG.test(sentencesOf(text.trim()).at(-1) ?? "");
