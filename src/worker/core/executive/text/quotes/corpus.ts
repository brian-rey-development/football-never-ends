import type { QuoteFrame } from "./frames/schema.ts";

let loaded: readonly QuoteFrame[] | undefined;

// The hand-written frames are most of what this module weighs, so they load the first time a quote is spoken instead of when the worker starts
export const loadQuoteCorpus = async () => {
	if (loaded === undefined) {
		loaded = (await import("./frames.ts")).QUOTE_FRAMES;
	}
};

export const quoteFrames = (): readonly QuoteFrame[] => {
	if (loaded === undefined) {
		throw new Error("The quote corpus is not loaded, await loadQuoteCorpus");
	}
	return loaded;
};

// A table derived from the corpus, built on its first read
export const fromCorpus = <T>(build: (frames: readonly QuoteFrame[]) => T) => {
	let value: { built: T } | undefined;
	return (): T => {
		value ??= { built: build(quoteFrames()) };
		return value.built;
	};
};
