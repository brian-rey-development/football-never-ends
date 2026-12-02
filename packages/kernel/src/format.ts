export const MINUS_SIGN = "−";

const PERCENT = 100;
const ORDINAL_SUFFIXES: Readonly<Record<number, string>> = {
	1: "st",
	2: "nd",
	3: "rd",
};
const TEENS_START = 11;
const TEENS_END = 13;

type SignedOptions = {
	/** Drops trailing zeros, so +5% reads better than +5.00%. */
	trim?: boolean;
};

/** A leading + or the true minus sign, and no sign at all on a zero. */
export const signed = (
	value: number,
	digits = 0,
	{ trim = false }: SignedOptions = {},
): string => {
	const fixed = Math.abs(value).toFixed(digits);
	const text = trim ? String(Number(fixed)) : fixed;
	if (Number(text) === 0) {
		return text;
	}
	return `${value > 0 ? "+" : MINUS_SIGN}${text}`;
};

/** A share from 0 to 1 as a percentage, rounded half away from zero by toFixed, with no sign on a zero. */
export const pct = (share: number, digits = 0): string => {
	const text = (share * PERCENT).toFixed(digits);
	return `${Number(text) === 0 ? text.replace("-", "") : text}%`;
};

/** The word alone, singular only for exactly one. */
export const plural = (
	word: string,
	count: number,
	pluralForm?: string,
): string => (count === 1 ? word : (pluralForm ?? `${word}s`));

/** English ordinal suffix on a whole number, as in 1st, 12th, 23rd. */
export const ordinal = (n: number): string => {
	const lastTwo = Math.abs(n) % 100;
	const teen = lastTwo >= TEENS_START && lastTwo <= TEENS_END;
	const suffix = teen ? "th" : (ORDINAL_SUFFIXES[lastTwo % 10] ?? "th");
	return `${n}${suffix}`;
};

export const upperCaseFirstLetter = <T extends string>(text: T) =>
	`${text.charAt(0).toUpperCase()}${text.slice(1)}` as Capitalize<T>;
