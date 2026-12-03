import { fromCorpus } from "./corpus.ts";
import type { QuoteFrame } from "./frames/schema.ts";

const KIN_GRAM_SIZE = 4;
const REPEAT_GRAM_SIZE = 3;
const ALTERNATION = /\[([^[\]]*)]/g;
const SLOT = /{\w+}/g;
const BREAK = "|";
const NON_WORD = /[^\d\s'a-z|-]/g;

const optionCount = (text: string) =>
	Math.max(
		1,
		...[...text.matchAll(ALTERNATION)].map((m) => m[1]!.split("|").length),
	);

// Every option of every alternation shows up in at least one variant, so a
// phrase that only some options say still links the frames that can say it.
export const variants = (text: string) =>
	Array.from({ length: optionCount(text) }, (_, k) =>
		text.replace(ALTERNATION, (_, body: string) => {
			const options = body.split("|");
			return options[Math.min(k, options.length - 1)]!;
		}),
	);

// Slots change from quote to quote, so they break the n-grams.
const gramsOf = (size: number) => (text: string) =>
	text
		.replace(SLOT, ` ${BREAK} `)
		.toLowerCase()
		.replace(NON_WORD, " ")
		.split(BREAK)
		.flatMap((segment) => {
			const words = segment.split(/\s+/).filter(Boolean);
			return words
				.slice(0, Math.max(0, words.length - size + 1))
				.map((_, i) => words.slice(i, i + size).join(" "));
		});

const literalGrams = (text: string, size: number) =>
	new Set(variants(text).flatMap(gramsOf(size)));

const framesByGram = (frames: readonly QuoteFrame[]) => {
	const byGram = new Map<string, Set<string>>();
	for (const frame of frames) {
		for (const gram of literalGrams(frame.text, KIN_GRAM_SIZE)) {
			byGram.set(gram, (byGram.get(gram) ?? new Set()).add(frame.id));
		}
	}
	return byGram;
};

const buildKin = (frames: readonly QuoteFrame[]) => {
	const kin = new Map<string, Set<string>>();
	for (const ids of framesByGram(frames).values()) {
		for (const id of ids) {
			const mine = kin.get(id) ?? new Set();
			ids.forEach((other) => other !== id && mine.add(other));
			kin.set(id, mine);
		}
	}
	return kin;
};

const kinTable = fromCorpus(buildKin);

const NO_KIN: ReadonlySet<string> = new Set();

export const phraseKin = (id: string): ReadonlySet<string> =>
	kinTable().get(id) ?? NO_KIN;

const trigramTable = fromCorpus<ReadonlyMap<string, ReadonlySet<string>>>(
	(frames) =>
		new Map(
			frames.map((frame) => [
				frame.id,
				literalGrams(frame.text, REPEAT_GRAM_SIZE),
			]),
		),
);

export const sharesPhrase = (a: string, b: string) => {
	const trigrams = trigramTable();
	const theirs = trigrams.get(b)!;
	return [...trigrams.get(a)!].some((gram) => theirs.has(gram));
};
