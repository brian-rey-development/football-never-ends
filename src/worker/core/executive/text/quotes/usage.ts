import { fromCorpus } from "./corpus.ts";
import { USAGE_HORIZON_WEEKS, type QuoteUsage } from "./generate.ts";
import type { SerializedQuoteUsage } from "../../../../../common/executiveTypes.ts";

const VERSION = 1 satisfies SerializedQuoteUsage["version"];

// The stored form is plain JSON, so export, import and IndexedDB never rely
// on structured clone of Maps. Week entries older than the longest cooldown
// are dropped, because they no longer block or fade anything. The rotation
// order is kept whole, because it compares a frame with its peers by count
// of quotes, not by weeks, and it is bounded by the number of frames.
const recentEntries = (map: ReadonlyMap<string, number>, now: number) =>
	Object.fromEntries(
		[...map].filter(([, week]) => now - week < USAGE_HORIZON_WEEKS),
	);

export const serializeQuoteUsage = (
	usage: QuoteUsage,
	now: number,
): SerializedQuoteUsage => ({
	version: VERSION,
	quotes: usage.quotes,
	league: recentEntries(usage.league, now),
	order: Object.fromEntries(usage.order),
	gm: Object.fromEntries(
		[...usage.gm]
			.map(([eid, map]) => [String(eid), recentEntries(map, now)] as const)
			.filter(([, map]) => Object.keys(map).length > 0),
	),
});

const fail = (why: string): never => {
	throw new Error(`malformed quote usage, ${why}`);
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const numbers = (value: unknown, what: string) => {
	if (!isRecord(value)) {
		return fail(`${what} is not a record`);
	}
	const entries = Object.entries(value);
	for (const [key, entry] of entries) {
		if (typeof entry !== "number" || !Number.isFinite(entry)) {
			fail(`${what}.${key} is not a number`);
		}
	}
	return new Map(entries as [string, number][]);
};

const EID = /^\d+$/;

const frameIds = fromCorpus<ReadonlySet<string>>(
	(frames) => new Set(frames.map((frame) => frame.id)),
);

// A re-import can retire frames, and their rotation entries would otherwise
// stay in every save forever, so loading keeps only frames that still exist.
const liveOrder = (value: unknown) =>
	new Map([...numbers(value, "order")].filter(([id]) => frameIds().has(id)));

const gmMaps = (value: unknown) => {
	if (!isRecord(value)) {
		return fail("gm is not a record");
	}
	return new Map(
		Object.entries(value).map(([eid, map]) => {
			if (!EID.test(eid)) {
				fail(`gm key ${eid} is not an eid`);
			}
			return [Number(eid), numbers(map, `gm.${eid}`)] as const;
		}),
	);
};

export const deserializeQuoteUsage = (stored: unknown): QuoteUsage => {
	if (!isRecord(stored) || stored["version"] !== VERSION) {
		return fail(`expected version ${VERSION}`);
	}
	const quotes = stored["quotes"];
	if (typeof quotes !== "number" || !Number.isInteger(quotes) || quotes < 0) {
		return fail("quotes is not a count");
	}
	return {
		quotes,
		league: numbers(stored["league"], "league"),
		order: liveOrder(stored["order"]),
		gm: gmMaps(stored["gm"]),
	};
};
