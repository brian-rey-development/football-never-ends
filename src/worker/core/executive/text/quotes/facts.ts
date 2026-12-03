import type { QuoteFactKey } from "./frames/schema.ts";

const VOWEL_START = /^[aeiou]/i;

export const roundFacts = (
	round: string,
): Pick<Record<QuoteFactKey, string>, "round" | "aRound"> => ({
	round,
	aRound: `${VOWEL_START.test(round) ? "an" : "a"} ${round}`,
});
