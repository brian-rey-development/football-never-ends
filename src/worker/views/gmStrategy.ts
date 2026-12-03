import { loadLeagueEvidence } from "../core/executive/gm/index.ts";
import type { GmEvidence } from "../../common/executiveEvidenceTypes.ts";
import { idb } from "../db/idb.ts";

// A GM who has left a team has no roster to read evidence from
const NO_EVIDENCE: GmEvidence = {
	metrics: [],
	arrivedCount: 0,
	rosterCount: 0,
};

// The strategy tab's data, loaded on its own so the profile header and the
// overview do not wait on the league wide evidence. Undefined when the eid is
// not a GM.
export const getGmStrategy = async (
	eid: number,
): Promise<GmEvidence | undefined> => {
	const gm = Number.isNaN(eid)
		? undefined
		: await idb.cache.executives.get(eid);
	if (gm?.role !== "gm") {
		return undefined;
	}
	return (await loadLeagueEvidence()).get(gm.eid) ?? NO_EVIDENCE;
};
