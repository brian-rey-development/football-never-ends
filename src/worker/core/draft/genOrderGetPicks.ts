import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { Team } from "../../../common/types/team.ts";

const canHaveMockPick = (t: Team) =>
	!t.disabled &&
	!(g.get("challengeNoDraftPicks") && g.get("userTids").includes(t.tid));

const genMockPicks = async () => {
	const mockDraftPicks: DraftPick[] = [];

	const teams = await idb.cache.teams.getAll();

	for (let round = 1; round <= g.get("numDraftRounds"); round++) {
		for (const t of teams.filter(canHaveMockPick)) {
			mockDraftPicks.push({
				dpid: -1,
				tid: t.tid,
				originalTid: t.tid,
				round,
				pick: 0,
				season: g.get("season"),
			});
		}
	}

	return mockDraftPicks;
};

const genOrderGetPicks = async (mock: boolean) => {
	const draftPicks = helpers.deepCopy(
		await idb.cache.draftPicks.indexGetAll(
			"draftPicksBySeason",
			g.get("season"),
		),
	);

	if (draftPicks.length > 0 || !mock) {
		return draftPicks;
	}

	// If there's no draft picks and this is a mock call, generate mock picks for this season only. This applies for when numSeasonsFutureDraftPicks is 0.
	return genMockPicks();
};

export default genOrderGetPicks;
