import type { EventBBGM } from "../../../../../common/types/events.ts";
import type { Executive } from "../../../../../common/executiveTypes.ts";
import type { Player } from "../../../../../common/types/player.ts";
import { idb } from "../../../../db/idb.ts";
import g from "../../../../util/g.ts";
import { getPayrollSeason } from "../../../../util/getPayrollSeason.ts";
import { buildEvidenceInput } from "./build.ts";
import type { PlayerFacts } from "./playerFacts.ts";
import { loadSeasonFactsRange } from "./seasonFacts.ts";
import type { SeasonFacts } from "./seasonFacts.ts";
import type { EvidenceInput } from "../../../../../common/executiveEvidenceTypes.ts";

export type EvidenceRequest = { executive: Executive; tid: number };

const tenuresOn = ({ executive, tid }: EvidenceRequest) =>
	executive.tenures.filter((tenure) => tenure.tid === tid);

const earliestSeason = (requests: readonly EvidenceRequest[], season: number) =>
	Math.min(
		season,
		...requests.flatMap((r) => tenuresOn(r).map((t) => t.start.season)),
	);

const bucketByTid = (events: readonly EventBBGM[]) => {
	const buckets = new Map<number, EventBBGM[]>();
	for (const event of events) {
		for (const tid of new Set(event.tids ?? [])) {
			const bucket = buckets.get(tid);
			if (bucket) {
				bucket.push(event);
			} else {
				buckets.set(tid, [event]);
			}
		}
	}
	return buckets;
};

const readRosters = async (tids: Iterable<number>) =>
	new Map(
		await Promise.all(
			[...new Set(tids)].map(
				async (tid) =>
					[
						tid,
						await idb.cache.players.indexGetAll("playersByTid", tid),
					] as const,
			),
		),
	);

// A pid's facts come from the latest season that lists it, which was read last and so holds the most ratings rows. Players on a roster are whole and win.
const mergePlayers = (
	facts: readonly SeasonFacts[],
	rosters: ReadonlyMap<number, Player[]>,
): Map<number, PlayerFacts> =>
	new Map([
		...facts.flatMap((f) => [...f.players]),
		...[...rosters.values()].flat().map((p) => [p.pid, p] as const),
	]);

const sharedInputs = (players: ReadonlyMap<number, PlayerFacts>) => ({
	season: g.get("season"),
	phase: g.get("phase"),
	payrollSeason: getPayrollSeason(),
	salaryCap: g.get("salaryCap"),
	players,
});

const readShared = async (requests: readonly EvidenceRequest[]) => {
	const season = g.get("season");
	const facts = await loadSeasonFactsRange(
		earliestSeason(requests, season),
		season,
	);
	const rosters = await readRosters(requests.map((r) => r.tid));
	return {
		byTid: bucketByTid(facts.flatMap((f) => f.events)),
		rosters,
		shared: sharedInputs(mergePlayers(facts, rosters)),
	};
};

// Reads the events once per season and the players once, whatever the number of GMs, because each GM only needs the events that list his team. Seasons already read come from the season facts memo.
export const loadEvidenceInputs = async (
	requests: readonly EvidenceRequest[],
): Promise<Map<number, EvidenceInput>> => {
	if (requests.length === 0) {
		return new Map();
	}
	const { byTid, rosters, shared } = await readShared(requests);
	const inputFor = ({ executive, tid }: EvidenceRequest) =>
		buildEvidenceInput({
			...shared,
			tenures: tenuresOn({ executive, tid }),
			tid,
			events: byTid.get(tid) ?? [],
			roster: rosters.get(tid)!,
		});
	return new Map(requests.map((r) => [r.executive.eid, inputFor(r)]));
};
