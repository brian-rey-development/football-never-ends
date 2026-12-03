import { idb } from "../../db/idb.ts";
import { getTeamInfoCache } from "./getTeamInfoCache.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

const updateTeamCounts = async () => {
	const allTeams = await idb.cache.teams.getAll();
	await setGameAttributes({
		numActiveTeams: allTeams.filter((t) => !t.disabled).length,
		numTeams: allTeams.length,
		teamInfoCache: getTeamInfoCache(allTeams),
	});
};

export default updateTeamCounts;
