import g from "../../../util/g.ts";
import { idb } from "../../../db/idb.ts";
import teamOvr from "../ovr.ts";
import type { PickContext, ValueChangeCache } from "./types.ts";
import { consensusRoster } from "./teamOvrs.ts";
import { getEstWinPercent, ovrIndexToEstWinPercent } from "./winPercent.ts";

const getPlayersAfterTrade = async (
	tid: number,
	pidsAdd: number[],
	pidsRemove: number[],
) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const playersAfterTrade = players.filter((p) => !pidsRemove.includes(p.pid));
	for (const pid of pidsAdd) {
		const p = await idb.cache.players.get(pid);
		if (p) {
			playersAfterTrade.push(p);
		}
	}
	return playersAfterTrade;
};

// Position where a new row would be inserted, which is the end when no row is below it
const insertionIndex = <T>(rows: T[], isBelow: (row: T) => boolean) => {
	const index = rows.findIndex(isBelow);
	return index === -1 ? rows.length : index;
};

// The ovr rank of this team after the trade, among the teams as they are now. This team is removed from the cached list first, so no -1 for the worst team
const getNewTeamOvrIndex = async (
	cache: ValueChangeCache,
	context: PickContext,
) => {
	const { tid, pidsAdd, pidsRemove } = context;
	const otherTeamOvrs = cache.teamOvrs.filter((t) => t.tid !== tid);
	const players = await getPlayersAfterTrade(tid, pidsAdd, pidsRemove);
	const newTeamOvr = teamOvr(consensusRoster(players, cache.consensus));
	return insertionIndex(otherTeamOvrs, (t) => t.ovr < newTeamOvr);
};

const getNewWinPercent = async (
	cache: ValueChangeCache,
	futureDraft: boolean,
	context: PickContext,
) => {
	const teamSeason = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsBySeasonTid",
		[g.get("season"), context.tid],
	);
	const ovrIndex = await getNewTeamOvrIndex(cache, context);
	return getEstWinPercent({
		futureDraft,
		teamOvrWinp: ovrIndexToEstWinPercent(ovrIndex),
		teamSeason,
	});
};

// later we need to find the new ranks of this team's ovr/estimated win%
// it's cleaner to determine this by temporarily removing the old team info from the cached lists
export const getModifiedPickRank = async (
	cache: ValueChangeCache,
	futureDraft: boolean,
	context: PickContext,
) => {
	const otherWps = (futureDraft ? cache.future : cache).wps.filter(
		(w) => w.tid !== context.tid,
	);
	const newWp = await getNewWinPercent(cache, futureDraft, context);

	// Index to rank
	return insertionIndex(otherWps, (w) => newWp < w.wp) + 1;
};
