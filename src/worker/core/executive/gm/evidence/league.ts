import { isGm } from "../../kernel/roles.ts";
import type { GmExecutive } from "../../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../../common/types/phase.ts";
import { idb } from "../../../../db/idb.ts";
import g from "../../../../util/g.ts";
import { loadEvidenceInputs } from "./loadMany.ts";
import { withLeaguePercentiles } from "./percentiles.ts";
import { computeEvidence } from "./roster.ts";
import type {
	EvidenceInput,
	PercentileMetric,
	GmEvidence,
} from "../../../../../common/executiveEvidenceTypes.ts";
import { openTenureOf } from "../../kernel/tenure.ts";

export type CurrentGm = { executive: GmExecutive; tid: number };

export const evidenceKey = (parts: {
	lid: number;
	season: number;
	phase: Phase;
	nextEventEid: number;
	gmSignature: string;
}) =>
	[
		parts.lid,
		parts.season,
		parts.phase,
		parts.nextEventEid,
		parts.gmSignature,
	].join("|");

export const currentGms = async (): Promise<CurrentGm[]> => {
	const all = await idb.cache.executives.getAll();
	return all
		.filter(isGm)
		.flatMap((executive) => {
			const open = openTenureOf(executive);
			return open ? [{ executive, tid: open.tid }] : [];
		})
		.toSorted((a, b) => a.executive.eid - b.executive.eid);
};

const signatureOf = (gms: readonly CurrentGm[]) =>
	gms
		.map(({ executive, tid }) => {
			const start = openTenureOf(executive)!.start;
			return [
				executive.eid,
				tid,
				start.season,
				start.phase,
				start.eventEid ?? "",
			].join(".");
		})
		.join(",");

const toEvidence = (
	input: EvidenceInput,
	metrics: PercentileMetric[],
): GmEvidence => ({
	metrics,
	arrivedCount: input.roster.filter((p) => p.arrival !== "inherited").length,
	rosterCount: input.roster.length,
});

const compute = async (gms: readonly CurrentGm[]) => {
	const inputs = await loadEvidenceInputs(gms);
	const raw = new Map(
		[...inputs].map(([eid, input]) => [eid, computeEvidence(input)] as const),
	);
	const withPercentiles = withLeaguePercentiles(raw);
	return new Map(
		[...inputs].map(([eid, input]) => [
			eid,
			toEvidence(input, withPercentiles.get(eid)!),
		]),
	);
};

// Only the last result is kept, for the league that was open when it was made. A roster change with no event and no phase change, such as editing the salary cap, is not seen until the next one, so the views clear it on a game attribute update.
let memo:
	| { cache: object; key: string; result: Map<number, GmEvidence> }
	| undefined;

export const clearLeagueEvidenceMemo = () => {
	memo = undefined;
};

export const loadLeagueEvidence = async (): Promise<
	Map<number, GmEvidence>
> => {
	const gms = await currentGms();
	const key = evidenceKey({
		lid: g.get("lid"),
		season: g.get("season"),
		phase: g.get("phase"),
		nextEventEid: await idb.cache.nextId("events"),
		gmSignature: signatureOf(gms),
	});
	if (memo?.cache === idb.cache && memo.key === key) {
		return memo.result;
	}
	const cache = idb.cache;
	const result = await compute(gms);
	memo = { cache, key, result };
	return result;
};
