import type { Player, TeamScouting } from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { isFuzzDisabled } from "./estimate/fuzz.ts";
import { getScoutingLevel, loadScoutingLevels } from "./estimate/levels.ts";
import { outOfReach, readScoutable } from "./collegeRows.ts";
import {
	getCapacity,
	getTeamScouting,
	saveTeamScouting,
	serializeScouting,
} from "./state.ts";

export type ScoutingResult =
	| { success: true }
	| { success: false; message: string };

const fail = (message: string): ScoutingResult => ({ success: false, message });

const loadUserTeam = async () => {
	const tid = g.get("userTid");
	await loadScoutingLevels([tid]);
	const t = await idb.cache.teams.get(tid);
	return { tid, t, level: getScoutingLevel(tid) };
};

export const isScoutingEnabled = () => !isFuzzDisabled() && !g.get("spectator");

type RequestContext = { tid: number; scouting: TeamScouting; level: number };

const getAccessBlock = (p: Player, tid: number) => {
	if (!isScoutingEnabled()) {
		return "Scouting reports are not used in God Mode, spectator mode or multi team mode.";
	}
	if (p.tid === tid) {
		return "You already know the players on your own team.";
	}
	return outOfReach(p);
};

// Why this player can't be scouted right now, or undefined if he can
export const getRequestBlock = (
	p: Player,
	pid: number,
	{ tid, scouting, level }: RequestContext,
) => {
	const access = getAccessBlock(p, tid);
	if (access) {
		return access;
	}
	if (scouting.pending.some((req) => req.pid === pid)) {
		return "A report on this player is already on the way.";
	}
	if (getCapacity(scouting, level).remaining <= 0) {
		return "Your scouts have no capacity left this week.";
	}
};

const withRequest = (
	scouting: TeamScouting,
	pid: number,
	tid: number,
): TeamScouting => ({
	...scouting,
	used: scouting.used + 1,
	pending: [
		...scouting.pending,
		{
			pid,
			tid,
			season: g.get("season"),
			phase: g.get("phase"),
			week: scouting.week,
		},
	],
});

const request = async (pid: number): Promise<ScoutingResult> => {
	const { tid, t, level } = await loadUserTeam();
	const p = await readScoutable(pid);
	if (!t || !p) {
		return fail("Player not found.");
	}

	const scouting = getTeamScouting(t);
	const block = getRequestBlock(p, pid, { tid, scouting, level });
	if (block) {
		return fail(block);
	}

	await saveTeamScouting(tid, withRequest(scouting, pid, tid));
	return { success: true };
};

const cancel = async (pid: number): Promise<ScoutingResult> => {
	const { t } = await loadUserTeam();
	const scouting = t ? getTeamScouting(t) : undefined;
	const req = scouting?.pending.find((r) => r.pid === pid);
	if (!t || !scouting || !req) {
		return fail("No pending report on this player.");
	}

	const sameWeek = req.week === scouting.week;
	await saveTeamScouting(t.tid, {
		...scouting,
		used: sameWeek ? Math.max(0, scouting.used - 1) : scouting.used,
		pending: scouting.pending.filter((r) => r.pid !== pid),
	});
	return { success: true };
};

export const requestReport = (pid: number) =>
	serializeScouting(() => request(pid));

export const cancelReport = (pid: number) =>
	serializeScouting(() => cancel(pid));
