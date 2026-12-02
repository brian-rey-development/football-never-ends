import type { PlayerRatings } from "../types.ts";
import type {
	EstimateOptions,
	PlayerKey,
	RatingsEstimate,
	ScoutingPlayer,
} from "./types.ts";
import { createCompactor, freezeEstimate } from "./estimateCompactor.ts";
import {
	createRowIds,
	getRowValues,
	matchesRow,
	type RowSnapshot,
} from "./estimateRows.ts";
import { createGenerationMap } from "./generationMap.ts";

export type EstimateContext<Knowledge> = {
	// Changes when cached estimates can no longer be reused at all, like a new league, season or phase
	generation: string;
	playerKey: PlayerKey;
	knowledge: Knowledge;
	// Must change whenever knowledge changes, and with the perspective team, which the cache key leaves to it
	knowledgeKey: string;
};

type ComputeEstimate<Knowledge> = (
	p: ScoutingPlayer,
	row: PlayerRatings,
	perspectiveTid: number,
	options: EstimateOptions,
	knowledge: Knowledge,
) => RatingsEstimate;

type Entry = { values: RowSnapshot; estimate: RatingsEstimate; bytes: number };

// What an entry costs, measured with BENCH_MEMORY (heap and typed array stores after a full collection over 6,000 entries of each kind, 2,021 and 1,159 to 1,263, and 1,889 for a user view with intervals). An entry that carries the ovrs and pots of every position is the larger. Counting the heap alone missed the numbers of the row snapshot, which are in a typed array outside it, so the sizes this had before were 200 to 400 bytes short, which the 32 bit floats of the snapshot give back about half of.
export const ENTRY_BYTES_WITH_OVRS = 2_050;
export const ENTRY_BYTES_WITHOUT_OVRS = 1_300;

// The cache is emptied when the league, season or scouting seed changes and not at every phase (see createGenerationLabel), so the estimates of a season can fill it where those of a phase alone did not. Per generation of the cache, and the cache keeps two, so the most it holds is twice this, 152 MB, whatever the mix of entries (2 x 76 MB / 2,050 B is 74,100 entries that carry ovrs, and 2 x 76 MB / 1,300 B is 116,900 that do not), where 30,000 entries a generation could hold 162 MB at the old entry size. What a phase keeps is its working set, which is about 29k entries for the draft and free agency (about 59 MB with ovrs) and more than 32k for a day of trades (about 66 MB), the largest that was measured, and a generation holds 37,000 entries with ovrs, which is that with about 15% to spare. A generation that holds less than the working set makes the lookups of every pass over it miss, which measured 2.5 times slower in free agency at 10k entries and 2 times slower on a trade day at 30 MB. The 60 MB this was before held the day of trades only while an entry was weighed at 1,850 B.
export const MAX_BYTES_PER_GENERATION = 76_000_000;

const OVRS_BIT = 1;
const POTS_BIT = 2;
const INTERVALS_BIT = 4;

const getOptionBits = (options: EstimateOptions) =>
	(options.ovrs !== false ? OVRS_BIT : 0) |
	(options.pots !== false ? POTS_BIT : 0) |
	(options.intervals !== false ? INTERVALS_BIT : 0);

// The perspective team is already in the knowledge key, as the team whose errors and leans the estimate has
const buildKey = <Knowledge>(
	context: EstimateContext<Knowledge>,
	rowId: number,
	optionBits: number,
) => `${context.playerKey}|${context.knowledgeKey}|${optionBits}|${rowId}`;

// A context that is handed out again is for the same player and what the team knows of him, so the key of each of its rows and options is made once. Making it costs a string of about a hundred characters and hashing it, on every lookup.
type KeysOfRow = { row: PlayerRatings; keys: (string | undefined)[] };

const createKeys = <Knowledge>(getRowId: (row: PlayerRatings) => number) => {
	const byContext = new WeakMap<EstimateContext<Knowledge>, KeysOfRow>();
	return (
		context: EstimateContext<Knowledge>,
		row: PlayerRatings,
		options: EstimateOptions,
	) => {
		let found = byContext.get(context);
		if (found === undefined || found.row !== row) {
			found = { row, keys: [] };
			byContext.set(context, found);
		}
		const optionBits = getOptionBits(options);
		return (found.keys[optionBits] ??= buildKey(
			context,
			getRowId(row),
			optionBits,
		));
	};
};

const createGenerations = (onRotate: () => void) => {
	let generation: string | undefined;
	const entries = createGenerationMap<Entry>(
		MAX_BYTES_PER_GENERATION,
		(entry) => entry.bytes,
		onRotate,
	);

	const startGeneration = (newGeneration: string) => {
		if (newGeneration === generation) {
			return false;
		}
		generation = newGeneration;
		entries.clear();
		return true;
	};

	const clear = () => {
		generation = undefined;
		entries.clear();
	};

	return {
		get: entries.get,
		set: entries.set,
		startGeneration,
		size: entries.size,
		clear,
	};
};

type GetContext<Knowledge> = (
	p: ScoutingPlayer,
	perspectiveTid: number,
	scoutingLevel: number,
	options: EstimateOptions,
) => EstimateContext<Knowledge>;

type MemoParts<Knowledge> = {
	compute: ComputeEstimate<Knowledge>;
	getContext: GetContext<Knowledge>;
	compactor: ReturnType<typeof createCompactor>;
	cache: ReturnType<typeof createGenerations>;
	getKey: ReturnType<typeof createKeys<Knowledge>>;
};

const getContextInGeneration = <Knowledge>(
	{ getContext, cache, compactor }: MemoParts<Knowledge>,
	p: ScoutingPlayer,
	perspectiveTid: number,
	scoutingLevel: number,
	options: EstimateOptions,
) => {
	const context = getContext(p, perspectiveTid, scoutingLevel, options);
	if (cache.startGeneration(context.generation)) {
		compactor.clear();
	}
	return context;
};

const computeAndStore = <Knowledge>(
	{ compute, compactor, cache }: MemoParts<Knowledge>,
	key: string,
	context: EstimateContext<Knowledge>,
	p: ScoutingPlayer,
	row: PlayerRatings,
	perspectiveTid: number,
	options: EstimateOptions,
) => {
	const withOvrs = options.ovrs !== false;
	const computed = compute(p, row, perspectiveTid, options, context.knowledge);
	const estimate = freezeEstimate(
		compactor.compact(computed, context.knowledgeKey),
	);
	cache.set(key, {
		values: getRowValues(row, withOvrs),
		estimate,
		bytes: withOvrs ? ENTRY_BYTES_WITH_OVRS : ENTRY_BYTES_WITHOUT_OVRS,
	});
	return estimate;
};

const lookupEstimate = <Knowledge>(
	parts: MemoParts<Knowledge>,
	p: ScoutingPlayer,
	row: PlayerRatings,
	perspectiveTid: number,
	scoutingLevel: number,
	options: EstimateOptions,
) => {
	const context = getContextInGeneration(
		parts,
		p,
		perspectiveTid,
		scoutingLevel,
		options,
	);
	const key = parts.getKey(context, row, options);
	const withOvrs = options.ovrs !== false;
	const cached = parts.cache.get(key);
	if (cached && matchesRow(cached.values, row, withOvrs)) {
		return cached.estimate;
	}
	return computeAndStore(parts, key, context, p, row, perspectiveTid, options);
};

// Estimates are deterministic, so the same inputs always give the same result. Without this, every AI team re-estimated every free agent and prospect from scratch on every sim day.
export const memoizeEstimate = <Knowledge>(
	compute: ComputeEstimate<Knowledge>,
	getContext: GetContext<Knowledge>,
) => {
	const compactor = createCompactor();
	const cache = createGenerations(compactor.clear);
	const getKey = createKeys<Knowledge>(createRowIds());
	const parts: MemoParts<Knowledge> = {
		compute,
		getContext,
		compactor,
		cache,
		getKey,
	};

	const memoized = (
		p: ScoutingPlayer,
		row: PlayerRatings,
		perspectiveTid: number,
		scoutingLevel: number,
		options: EstimateOptions = {},
	) => lookupEstimate(parts, p, row, perspectiveTid, scoutingLevel, options);

	return Object.assign(memoized, {
		size: cache.size,
		sharedSdsSize: compactor.size,
		clear: cache.clear,
	});
};
