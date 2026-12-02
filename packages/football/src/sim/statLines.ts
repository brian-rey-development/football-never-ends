import type { SeasonStatKey } from "./types.ts";

export const SEASON_STAT_KEYS: readonly SeasonStatKey[] = [
	"pssTD",
	"rusTD",
	"recTD",
	"defSk",
	"fmb",
	"defInt",
	"pssInt",
	"krTD",
	"prTD",
	"defFmbFrc",
];

// Object.fromEntries cannot say which keys it built, so this is the one place a stat line gets its keys back
export const zeroStats = <K extends string>(keys: readonly K[]) =>
	Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number> &
		Record<string, number>;
