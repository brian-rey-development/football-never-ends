import g from "../../../util/g.ts";
import setGameAttributes from "../../league/setGameAttributes.ts";
import { loadQuoteCorpus } from "../text/quotes/corpus.ts";
import { emptyQuoteUsage, type QuoteUsage } from "../text/quotes/generate.ts";
import {
	deserializeQuoteUsage,
	serializeQuoteUsage,
} from "../text/quotes/usage.ts";

// Reading the usage needs the corpus, and a corpus that failed to load must fail the call instead of passing for a malformed attribute, which would start the usage empty and save it over the real one.
export const loadQuoteUsage = async (): Promise<QuoteUsage> => {
	await loadQuoteCorpus();
	try {
		return deserializeQuoteUsage(g.get("executiveQuoteUsage"));
	} catch (error) {
		console.error("Could not read the quote usage, starting empty", error);
		return emptyQuoteUsage();
	}
};

// Callers run inside serialized(), because two overlapping loads and saves
// would each keep only their own quote's usage.
export const saveQuoteUsage = async (usage: QuoteUsage, weekIndex: number) => {
	await setGameAttributes({
		executiveQuoteUsage: serializeQuoteUsage(usage, weekIndex),
	});
};
