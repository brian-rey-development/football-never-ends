import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { loadTeamPerception } from "../player/teamPerception.ts";
import { PHASE } from "../../../common/constants.ts";
import { orderBy } from "../../../common/utils.ts";

const getMaxNumCanProtect = (
	numProtectedPlayers: number,
	numPerTeam: number,
	numPlayers: number,
) =>
	Math.max(
		Math.min(numProtectedPlayers, numPlayers - numPerTeam),

		// Make sure maxNumCanProtect is never negative
		0,
	);

const autoProtect = async (tid: number): Promise<number[]> => {
	const expansionDraft = g.get("expansionDraft");
	if (
		g.get("phase") !== PHASE.EXPANSION_DRAFT ||
		expansionDraft.phase !== "protection"
	) {
		throw new Error("Invalid expansion draft phase");
	}

	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const maxNumCanProtect = getMaxNumCanProtect(
		expansionDraft.numProtectedPlayers,
		expansionDraft.numPerTeam,
		players.length,
	);
	const perceive = await loadTeamPerception([tid], { ovrs: false });
	return orderBy(players, (p) => perceive(tid, p).value, "desc")
		.slice(0, maxNumCanProtect)
		.map((p) => p.pid);
};

export default autoProtect;
