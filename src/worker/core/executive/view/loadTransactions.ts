import type { EventBBGM } from "../../../../common/types/events.ts";
import type { Executive } from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { eventMark } from "../gm/evidence/build.ts";
import { toPlayerFacts } from "../gm/evidence/playerFacts.ts";
import type { PlayerFacts } from "../gm/evidence/playerFacts.ts";
import { loadSeasonFactsRange } from "../gm/evidence/seasonFacts.ts";
import type { SeasonFacts } from "../gm/evidence/seasonFacts.ts";
import { tenureCovers } from "../kernel/tenure.ts";
import { transactionRows } from "./transactions.ts";
import type { TransactionRow } from "./transactions.ts";

const FETCH_MARGIN = 2;

// Re-signs are in the season facts for the evidence but the list does not show
// them, so they must not take a place in the newest events it reads
const ownEvents = (gm: Executive, events: readonly EventBBGM[]) =>
	events.filter((event) => {
		const mark = eventMark(event);
		return (
			event.type !== "reSigned" &&
			mark !== undefined &&
			gm.tenures.some(
				(t) => event.tids?.includes(t.tid) && tenureCovers(t, t.tid, mark),
			)
		);
	});

// Trades and signings are in the season facts already. Only the draft picks of the newest events still need a read.
const readPlayers = async (
	events: readonly EventBBGM[],
	facts: readonly SeasonFacts[],
) => {
	const players = new Map<number, PlayerFacts>(
		facts.flatMap((f) => [...f.players]),
	);
	const missing = [
		...new Set(events.flatMap((event) => event.pids ?? [])),
	].filter((pid) => !players.has(pid));
	const found =
		missing.length === 0
			? []
			: await idb.merged.players.getAll(
					{ pids: missing },
					{ map: toPlayerFacts },
				);
	return new Map([...players, ...found.map((p) => [p.pid, p] as const)]);
};

const newestOwn = (
	gm: Executive,
	facts: readonly SeasonFacts[],
	count: number,
) =>
	ownEvents(
		gm,
		facts.flatMap((f) => f.events),
	)
		.toSorted((a, b) => b.eid - a.eid)
		.slice(0, count);

const rowsOf = (
	gm: Executive,
	events: readonly EventBBGM[],
	players: ReadonlyMap<number, PlayerFacts>,
	limit: number,
) =>
	[...new Set(gm.tenures.map((t) => t.tid))]
		.flatMap((tid) =>
			transactionRows({ tenures: gm.tenures, tid, events, players, limit }),
		)
		.toSorted((a, b) => b.eid - a.eid)
		.slice(0, limit);

// Only the newest events are read for players, since the page lists a short tail
export const loadTransactions = async (
	gm: Executive,
	limit: number,
): Promise<TransactionRow[]> => {
	const season = g.get("season");
	const first = Math.min(season, ...gm.tenures.map((t) => t.start.season));
	const facts = await loadSeasonFactsRange(first, season);
	const own = newestOwn(gm, facts, limit * FETCH_MARGIN);
	return rowsOf(gm, own, await readPlayers(own, facts), limit);
};
