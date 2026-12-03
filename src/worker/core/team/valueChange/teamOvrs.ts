import { last } from "@fne/kernel";
import { idb } from "../../../db/idb.ts";
import { groupByUnique } from "../../../../common/utils.ts";
import type { Player } from "../../../../common/types/player.ts";
import { PUBLIC_TID } from "@fne/football/scouting";
import teamOvr from "../ovr.ts";
import type { Perceive, TeamOvr, ToUpdate, ValueChangeCache } from "./types.ts";

// Teams are ranked on what everybody can see of their players, not on the true ratings, so projected picks do not leak who is really good
export const consensusRoster = (players: Player[], consensus: Perceive) =>
	players.map((p) => {
		const perception = consensus(PUBLIC_TID, p);
		return {
			pid: p.pid,
			injury: p.injury,
			ratings: {
				ovr: perception.ovr,
				ovrs: perception.ovrs,
				pos: last(p.ratings).pos,
			},
		};
	});

export const loadPlayersByTid = async () =>
	Map.groupBy(
		await idb.cache.players.indexGetAll("playersByTid", [0, Infinity]),
		(p) => p.tid,
	);

// Teams not in teamsToUpdate keep their ovr from the previous cache, since nothing changed for them
export const reusableOvrs = (
	prevCache: ValueChangeCache | undefined,
	teamsToUpdate: ToUpdate["teams"],
) => {
	if (!prevCache || !Array.isArray(teamsToUpdate)) {
		return (_tid: number): TeamOvr | undefined => undefined;
	}
	const byTid = groupByUnique(prevCache.teamOvrs, "tid");
	return (tid: number): TeamOvr | undefined =>
		teamsToUpdate.includes(tid) ? undefined : byTid[tid];
};

export const computeTeamOvrs = (
	playersByTid: Map<number, Player[]>,
	consensus: Perceive,
	reuse: (tid: number) => TeamOvr | undefined,
) => {
	const teamOvrs: TeamOvr[] = [];
	for (const [tid, players] of playersByTid) {
		const ovr = () => teamOvr(consensusRoster(players, consensus));
		teamOvrs.push(reuse(tid) ?? { tid, ovr: ovr() });
	}
	return teamOvrs.sort((a, b) => b.ovr - a.ovr);
};
