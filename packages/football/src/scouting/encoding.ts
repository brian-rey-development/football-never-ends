import type { InjurySeverity } from "./injurySeverity.ts";
import type { ReportKnowledge } from "./types.ts";

// What a player's knowledge is made of is part of a cache key, so it is kept as text of primitives. Everything that writes or reads that text is here, next to the types of what it holds.
const ENTRY_SEPARATOR = "|";
const SEASON_SEPARATOR = "+";
const FIELD_SEPARATOR = ":";

export const KEY_SEPARATOR = FIELD_SEPARATOR;

const splitEntries = (text: string) =>
	text === "" ? [] : text.split(ENTRY_SEPARATOR);

const toNumbers = (entry: string) => entry.split(FIELD_SEPARATOR).map(Number);

const SEVERITIES: readonly string[] = ["minor", "moderate", "significant"];

const isSeverity = (text: string): text is InjurySeverity =>
	SEVERITIES.includes(text);

export const encodeSeasons = (seasons: readonly number[]) =>
	[...new Set(seasons)].toSorted((a, b) => a - b).join(SEASON_SEPARATOR);

export const parseSeasons = (text: string) =>
	new Set(text === "" ? [] : text.split(SEASON_SEPARATOR).map(Number));

export const hasSeason = (text: string, season: number) =>
	text !== "" && text.split(SEASON_SEPARATOR).includes(String(season));

export const encodeReports = (reports: readonly ReportKnowledge[]) =>
	reports
		.map((report) =>
			[
				report.deliveredSeason,
				report.precision,
				report.count,
				report.first,
			].join(FIELD_SEPARATOR),
		)
		.join(ENTRY_SEPARATOR);

export const parseReports = (text: string): ReportKnowledge[] =>
	splitEntries(text).map((entry) => {
		const [deliveredSeason = 0, precision = 0, count = 1, first = 0] =
			toNumbers(entry);
		return { deliveredSeason, precision, count, first };
	});

export type ShareEntry = { season: number; share: number };

export const encodeShares = (entries: readonly ShareEntry[]) =>
	entries
		.map(({ season, share }) => `${season}${FIELD_SEPARATOR}${share}`)
		.join(ENTRY_SEPARATOR);

export const parseShares = (text: string) =>
	new Map(
		splitEntries(text).map((entry) => {
			const [season = 0, share = 0] = toNumbers(entry);
			return [season, share] as const;
		}),
	);

export type InjuryEntry = { season: number; severity: InjurySeverity };

export const encodeInjuries = (entries: readonly InjuryEntry[]) =>
	entries
		.map(({ season, severity }) => `${season}${FIELD_SEPARATOR}${severity}`)
		.join(ENTRY_SEPARATOR);

export const parseInjuries = (text: string): InjuryEntry[] =>
	splitEntries(text).flatMap((entry) => {
		const [season = "", severity = ""] = entry.split(FIELD_SEPARATOR);
		return isSeverity(severity) ? [{ season: Number(season), severity }] : [];
	});
