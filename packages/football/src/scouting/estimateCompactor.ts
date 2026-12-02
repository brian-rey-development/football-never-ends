import type { RatingsEstimate } from "./types.ts";

// Cached estimates are shared by every caller, so a caller changing one would corrupt it for everybody else. Frozen, that is a TypeError instead.
export const freezeEstimate = (estimate: RatingsEstimate) => {
	for (const value of Object.values(estimate)) {
		if (typeof value === "object" && value !== null) {
			Object.freeze(value);
		}
	}
	return Object.freeze(estimate);
};

const sameRecord = (a: Record<string, number>, b: Record<string, number>) => {
	const keys = Object.keys(a);
	return (
		keys.length === Object.keys(b).length &&
		keys.every((key) => a[key] === b[key])
	);
};

// Records built one key at a time take about twice the memory of a copy, and rating sds only depend on how well the team knows the player, so identical sds are stored once. This roughly halves the memory per cached estimate. The shared sds are dropped whenever the cache drops entries, so what is kept alongside the estimates never outgrows them.
export const createCompactor = () => {
	const sharedSds = new Map<string, Record<string, number>>();

	const shareSds = (knowledgeKey: string, sds: Record<string, number>) => {
		const shared = sharedSds.get(knowledgeKey);
		if (shared && sameRecord(shared, sds)) {
			return shared;
		}
		const copy = Object.freeze({ ...sds });
		sharedSds.set(knowledgeKey, copy);
		return copy;
	};

	const compact = (estimate: RatingsEstimate, knowledgeKey: string) => {
		const compacted: RatingsEstimate = {
			...estimate,
			ratings: { ...estimate.ratings },
			sds: shareSds(knowledgeKey, estimate.sds),
		};
		if (estimate.ovrs) {
			compacted.ovrs = { ...estimate.ovrs };
		}
		if (estimate.pots) {
			compacted.pots = { ...estimate.pots };
		}
		return compacted;
	};

	return {
		compact,
		clear: () => sharedSds.clear(),
		size: () => sharedSds.size,
	};
};
