import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { orderBy } from "../../../common/utils.ts";

type RankableTeam = {
	seasonAttrs: {
		did: number;
	};
	tid: number;
};

// Winning percentage by tid, only for teams with a record last season
const getLastWinpByTid = async () => {
	const lastSeason = g.get("season") - 1;
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[lastSeason], [lastSeason, "Z"]],
	);
	return new Map(teamSeasons.map((ts) => [ts.tid, helpers.calcWinp(ts)]));
};

const rankDivision = <T extends RankableTeam>(
	teams: T[],
	did: number,
	winpByTid: Map<number, number>,
) => {
	const withRecord = teams.filter(
		(t) => t.seasonAttrs.did === did && winpByTid.has(t.tid),
	);
	return orderBy(
		withRecord,
		[(t) => winpByTid.get(t.tid)!, (t) => t.tid],
		["desc", "asc"],
	);
};

// Last season's place in the division by winning percentage, with tid as the tiebreaker. Teams with no record last season, like all of them in the first season, get no rank.
const addLastDivRanks = async <T extends RankableTeam>(
	teams: T[],
): Promise<(T & { lastDivRank?: number })[]> => {
	const winpByTid = await getLastWinpByTid();

	const rankByTid = new Map<number, number>();
	const dids = new Set(teams.map((t) => t.seasonAttrs.did));
	for (const did of dids) {
		for (const [rank, t] of rankDivision(teams, did, winpByTid).entries()) {
			rankByTid.set(t.tid, rank);
		}
	}

	return teams.map((t) => ({ ...t, lastDivRank: rankByTid.get(t.tid) }));
};

export default addLastDivRanks;
