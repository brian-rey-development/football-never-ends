import { createQueue } from "@fne/kernel";
import { getReportsPerWeek } from "../../../common/scoutingReports.ts";
import type { Team } from "../../../common/types/team.ts";
import type { TeamScouting } from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";

export const EMPTY_SCOUTING: TeamScouting = {
	week: 0,
	used: 0,
	daysIntoWeek: 0,
	pending: [],
};

export const getTeamScouting = (t: Team | undefined): TeamScouting =>
	t?.scouting ?? EMPTY_SCOUTING;

// Requests, cancels and deliveries read the team's scouting state, wait for something, and write it back, so two of them overlapping would overwrite each other. Running them one after another makes each see the other's result.
export const serializeScouting = createQueue();

// Only scouting is written, on the team as it is now, so anything else changed on the team while the caller waited is kept
export const saveTeamScouting = async (tid: number, scouting: TeamScouting) => {
	const t = await idb.cache.teams.get(tid);
	if (t) {
		await idb.cache.teams.put({ ...t, scouting });
	}
};

export const getCapacity = (scouting: TeamScouting, level: number) => {
	const perWeek = getReportsPerWeek(level);
	return {
		perWeek,
		used: scouting.used,
		remaining: Math.max(0, perWeek - scouting.used),
	};
};

export const startNewWeek = (scouting: TeamScouting): TeamScouting => ({
	...scouting,
	week: scouting.week + 1,
	used: 0,
	daysIntoWeek: 0,
});
