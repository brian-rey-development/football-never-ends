import { COLLEGE_PID_BASE, PLAYER } from "../../../common/constants.ts";
import { isCollegePlayer } from "../../../common/isCollegePlayer.ts";
import type {
	Player,
	ScoutingReport,
	TeamScouting,
} from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import college, { collegeOn } from "../college/index.ts";

const NOT_ELIGIBLE_YET = "This player is not draft eligible yet.";
const GONE = "This player can no longer be scouted.";

const fromCollege = async (pid: number) => {
	const p = await college.userPlayers.get(pid);
	return p && college.asProspect(p);
};

// A player a scout can be sent to, wherever his row lives. A college player comes back as a prospect of the draft he can first be in, which is how the estimate model has to read him.
export const readScoutable = async (pid: number) =>
	(await idb.cache.players.get(pid)) ?? (await fromCollege(pid));

export const readCollegeScoutables = async (pids: readonly number[]) =>
	(await college.userPlayers.getAll(pids)).map(college.asProspect);

// Why a scout cannot be sent to him, or undefined if one can
export const outOfReach = (p: Player) => {
	if (isCollegePlayer(p)) {
		return college.draftEligible(p) ? undefined : NOT_ELIGIBLE_YET;
	}
	return p.tid < PLAYER.UNDRAFTED ? GONE : undefined;
};

const withReport = (p: Player, report: ScoutingReport): Player => ({
	...p,
	scoutingReports: [...(p.scoutingReports ?? []), report],
});

// A college player's report is staged on his row and saved with the league. Returns whether it was written.
export const addReport = async (p: Player, report: ScoutingReport) => {
	if (isCollegePlayer(p)) {
		return college.userPlayers.edit(p.pid, { report });
	}
	await idb.cache.players.put(withReport(p, report));
	return true;
};

const isCollegePid = (pid: number) => pid >= COLLEGE_PID_BASE;

const unique = (pids: number[]) => [...new Set(pids)];

// The team keeps the pids of the college players it holds a report on, because those rows are outside the cache and the reports page cannot look through every college player to find them
export const rememberScouted = (
	scouting: TeamScouting,
	pid: number,
): TeamScouting =>
	isCollegePid(pid)
		? {
				...scouting,
				collegeScouted: unique([...(scouting.collegeScouted ?? []), pid]),
			}
		: scouting;

// The college players the reports page has to read: the ones with a report and the ones with a request
export const collegePidsOf = (scouting: TeamScouting) =>
	unique([
		...(scouting.collegeScouted ?? []),
		...scouting.pending.map((req) => req.pid).filter(isCollegePid),
	]);

// A player who was promoted or who left is found in the cache or nowhere, so his pid is dropped. With the setting off nobody can be looked up, and the list is kept for the day it is back on.
export const forgetGone = async (
	scouting: TeamScouting,
): Promise<TeamScouting> => {
	const kept = scouting.collegeScouted ?? [];
	if (kept.length === 0 || !collegeOn()) {
		return scouting;
	}
	const still = new Set(
		(await college.userPlayers.getAll(kept)).map((p) => p.pid),
	);
	return { ...scouting, collegeScouted: kept.filter((pid) => still.has(pid)) };
};
