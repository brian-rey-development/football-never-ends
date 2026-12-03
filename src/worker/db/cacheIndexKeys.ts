import type { CacheIndexInfo } from "../../common/storeDefs.ts";
import type { IndexedRow, Placement } from "./cacheIndex.ts";

export type IndexInfo = CacheIndexInfo;

// Hacks to support stringifying/parsing an array containing strings and numbers, including Infinity. Currently used for retiredYear.
export const stringifyInfinity = (array: (number | string | boolean)[]) => {
	return JSON.stringify(array);
};
export const parseInfinity = (string: string) => {
	return JSON.parse(string).map((val: unknown) =>
		val === null ? Infinity : val,
	);
};

// Rows of every store pass through the engine below, which only reads the fields the primary key and the indexes name. The StoreAPI of each store gives them their type back.
export type Row = IndexedRow;

export type IndexKeyPart = number | string | boolean;

export const retype = <T>(value: unknown) => value as T;

export const getIndexKey = (index: IndexInfo, row: Row) => {
	if (index.key.length === 1) {
		return retype<IndexKeyPart | IndexKeyPart[]>(row[index.key[0]!]);
	}

	// Array keys are special, because they need to be stored in a JS object and then recovered
	return stringifyInfinity(
		index.key.map((field) => {
			return field === "draft.year"
				? retype<{ draft: { year: number } }>(row).draft.year
				: retype<IndexKeyPart>(row[field]);
		}),
	);
};

// Keys a row is indexed under in a multiEntry index, which is each unique value in the array, or none if it's missing. IndexedDB also skips duplicate values like this.
export const getIndexKeys = (index: IndexInfo, row: Row): unknown[] => {
	if (!index.multiEntry) {
		throw new Error(`Index ${index.name} is not multiEntry`);
	}

	const key = getIndexKey(index, row);
	return Array.isArray(key) ? Array.from(new Set(key)) : [];
};

// Indexes that can be updated one row at a time. A unique index keeps one row per key and a multiEntry index puts a row under several keys, so both are rebuilt instead.
export const isIncremental = (index: IndexInfo) =>
	!index.unique && !index.multiEntry;

export const getPlacement = (index: IndexInfo, row: IndexedRow): Placement => ({
	key: getIndexKey(index, row),
});

export const sameKeys = (a: unknown[], b: unknown[]) => {
	return a.length === b.length && a.every((key, i) => key === b[i]);
};
