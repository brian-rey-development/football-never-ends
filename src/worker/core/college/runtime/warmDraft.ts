import type { Player } from "../../../../common/types/player.ts";
import { getConsensusEstimate } from "../../player/teamPerception.ts";
import { draftCandidates } from "@fne/college";
import * as pending from "../io/pending.ts";
import { breathe } from "./runs.ts";

export const WARM_BATCH = 250;

// Makes the public estimate of every player who could leave after the season, a batch at a time, so the step that names the leavers finds them made. An estimate is kept by what it was made from, so a player the close changes is estimated again and every other one is found. A discard stops it, since the rows may belong to a league that is gone.
export const warmDraftEstimates = async (
	players: readonly Player[],
	season: number,
) => {
	const asked = pending.epoch();
	const candidates = draftCandidates(players, season);
	for (let at = 0; at < candidates.length; at += WARM_BATCH) {
		if (pending.epoch() !== asked) {
			return;
		}
		candidates
			.slice(at, at + WARM_BATCH)
			.forEach((p) => getConsensusEstimate(p));
		await breathe();
	}
};
