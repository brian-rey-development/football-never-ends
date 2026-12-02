const GOLDEN_MULTIPLIER = 0x9e3779b1;
const LIST_SHIFT = 15;
const FINAL_SHIFT_A = 16;
const FINAL_SHIFT_B = 13;
const FINAL_MULTIPLIER_A = 0x85ebca6b;
const FINAL_MULTIPLIER_B = 0xc2b2ae35;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const JAVA_STRING_MULTIPLIER = 31;
const UINT32_RANGE = 2 ** 32;
const HALF = 0.5;

/** Hash of a list of integers to an unsigned 32 bit number. */
export const hash32 = (values: readonly number[]): number => {
	let h = 0;
	for (const value of values) {
		h = Math.imul(h ^ value, GOLDEN_MULTIPLIER);
		h ^= h >>> LIST_SHIFT;
	}
	h = Math.imul(h ^ (h >>> LIST_SHIFT), FINAL_MULTIPLIER_A);
	h = Math.imul(h ^ (h >>> FINAL_SHIFT_B), FINAL_MULTIPLIER_B);
	return (h ^ (h >>> FINAL_SHIFT_A)) >>> 0;
};

/** FNV-1a over UTF-16 code units, unsigned. */
export const fnv1a = (text: string): number => {
	let hash = FNV_OFFSET;
	for (let i = 0; i < text.length; i++) {
		hash = Math.imul(hash ^ text.charCodeAt(i), FNV_PRIME);
	}
	return hash >>> 0;
};

/** The murmur3 finalizer, which spreads a change of any input bit over every output bit. */
export const fmix32 = (hash: number): number => {
	let h = hash ^ (hash >>> FINAL_SHIFT_A);
	h = Math.imul(h, FINAL_MULTIPLIER_A);
	h ^= h >>> FINAL_SHIFT_B;
	h = Math.imul(h, FINAL_MULTIPLIER_B);
	return (h ^ (h >>> FINAL_SHIFT_A)) >>> 0;
};

/** Continues a multiplicative hash of text from `state`, one code unit at a time. Signed, as the caller mixes it next. */
export const hashCharsFrom = (state: number, text: string): number => {
	let h = state;
	for (let i = 0; i < text.length; i++) {
		h = Math.imul(h ^ text.charCodeAt(i), GOLDEN_MULTIPLIER);
	}
	return h;
};

/** The 31 multiplier string hash, unsigned, one code point at a time. */
export const hashString31 = (text: string): number => {
	let hash = 0;
	for (const char of text) {
		hash = (Math.imul(hash, JAVA_STRING_MULTIPLIER) + char.charCodeAt(0)) >>> 0;
	}
	return hash;
};

/** One integer times the golden ratio constant, unsigned. */
export const goldenHash = (value: number): number =>
	Math.imul(value, GOLDEN_MULTIPLIER) >>> 0;

/** An unsigned 32 bit hash as a number in [0, 1). */
export const uint32ToUnit = (hash: number): number => hash / UINT32_RANGE;

/** An unsigned 32 bit hash as a number in (0, 1), safe to feed to a logarithm. */
export const uint32ToOpenUnit = (hash: number): number =>
	(hash + HALF) / UINT32_RANGE;
