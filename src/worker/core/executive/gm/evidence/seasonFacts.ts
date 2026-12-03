import type { EventBBGM } from "../../../../../common/types/events.ts";
import { idb } from "../../../../db/idb.ts";
import g from "../../../../util/g.ts";
import { toPlayerFacts } from "./playerFacts.ts";
import type { PlayerFacts } from "./playerFacts.ts";

export type SeasonFacts = {
	season: number;
	events: readonly EventBBGM[];
	players: ReadonlyMap<number, PlayerFacts>;
};

type EventsEntry = { stamp: number; events: Promise<EventBBGM[]> };

type Memo = {
	cache: object;
	lid: number;
	events: Map<number, EventsEntry>;
	players: Map<number, Map<number, PlayerFacts>>;
};

// A finished season no longer gains events, so its entry never goes stale. The
// current season's entry is stamped with the next event id and so is read again
// after any new event.
const FINISHED = -1;

// Only the trades, signings, re-signs and draft picks are kept, since they are
// what a GM's evidence and transaction list read
const isFact = (event: EventBBGM) =>
	event.type === "trade" ||
	event.type === "freeAgent" ||
	event.type === "reSigned" ||
	event.type === "draft";

const factPids = (events: readonly EventBBGM[]) =>
	events.flatMap((event) => event.pids ?? []);

let memo: Memo | undefined;

// The memo belongs to one open league. Opening another league, or creating or
// importing one over the same lid, makes a new cache object, so the memo is
// dropped without any caller having to remember to.
const currentMemo = (): Memo => {
	const lid = g.get("lid");
	if (memo?.cache !== idb.cache || memo.lid !== lid) {
		memo = { cache: idb.cache, lid, events: new Map(), players: new Map() };
	}
	return memo;
};

// For writes that change the events of a season already read, like an undone
// trade or deleted old data. A read still running keeps writing into the memo it
// started with, which is no longer the current one.
export const clearSeasonFacts = () => {
	memo = undefined;
};

const eventsOf = (m: Memo, season: number, stamp: number) => {
	const hit = m.events.get(season);
	if (hit?.stamp === stamp) {
		return hit.events;
	}
	const events = idb.merged.events.getAll({ season }, { filter: isFact });
	m.events.set(season, { stamp, events });
	events.catch(() => {
		if (m.events.get(season)?.events === events) {
			m.events.delete(season);
		}
	});
	return events;
};

const knownPlayers = (m: Memo, season: number) => {
	const known = m.players.get(season) ?? new Map<number, PlayerFacts>();
	m.players.set(season, known);
	return known;
};

const missingBySeason = (
	m: Memo,
	eventsBySeason: ReadonlyMap<number, readonly EventBBGM[]>,
) =>
	new Map(
		[...eventsBySeason].map(([season, events]) => {
			const known = knownPlayers(m, season);
			const missing = [...new Set(factPids(events))].filter(
				(pid) => !known.has(pid),
			);
			return [season, missing] as const;
		}),
	);

const keepFound = (
	m: Memo,
	missing: ReadonlyMap<number, readonly number[]>,
	found: readonly PlayerFacts[],
) => {
	const byPid = new Map(found.map((facts) => [facts.pid, facts] as const));
	for (const [season, pids] of missing) {
		const known = knownPlayers(m, season);
		for (const facts of pids.flatMap((pid) => byPid.get(pid) ?? [])) {
			known.set(facts.pid, facts);
		}
	}
};

// A pid's facts are fixed once its event is logged, because each event points at
// a ratings row that already exists, so they are read once per season
const readMissingPlayers = async (
	m: Memo,
	eventsBySeason: ReadonlyMap<number, readonly EventBBGM[]>,
) => {
	const missing = missingBySeason(m, eventsBySeason);
	const pids = [...new Set([...missing.values()].flat())];
	if (pids.length > 0) {
		const found = await idb.merged.players.getAll(
			{ pids },
			{ map: toPlayerFacts },
		);
		keepFound(m, missing, found);
	}
};

const readSeasons = async (m: Memo, seasons: readonly number[]) => {
	const current = g.get("season");
	const nextEid = await idb.cache.nextId("events");
	const read = await Promise.all(
		seasons.map(
			async (season) =>
				[
					season,
					await eventsOf(m, season, season < current ? FINISHED : nextEid),
				] as const,
		),
	);
	return new Map(read);
};

// Reads every season in the range with one read of the events of each and one read of the players, and keeps what it read for the next call
export const loadSeasonFactsRange = async (
	first: number,
	last: number,
): Promise<SeasonFacts[]> => {
	const m = currentMemo();
	const seasons = Array.from({ length: last - first + 1 }, (_, i) => first + i);
	const eventsBySeason = await readSeasons(m, seasons);
	await readMissingPlayers(m, eventsBySeason);
	return seasons.map((season) => ({
		season,
		events: eventsBySeason.get(season)!,
		players: knownPlayers(m, season),
	}));
};
