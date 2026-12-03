import type { Team } from "../../../common/types/team.ts";
import { groupByUnique } from "../../../common/utils.ts";

// p.id is for call from play.ts
const getPlayerPid = (p: { pid: number }) => p.pid ?? (p as { id?: number }).id;

// Keep in sync with schedule.ts
const orderByDepth = <T extends { pid: number }>(
	depthPids: number[],
	players: T[],
	playersByPid: Record<number, T | undefined>,
) => {
	const depthPidsSet = new Set(depthPids);
	const inDepth = depthPids.map((pid) => playersByPid[pid]);
	const notInDepth = players.filter((p) => !depthPidsSet.has(getPlayerPid(p)));
	return [...inDepth, ...notInDepth].filter((p) => p !== undefined);
};

// Translate team.depth from pids to player objects, while validating that it contains all players on the team (supplied by `players`) and no extraneous players.
const getDepthPlayers = <T extends { pid: number }>(
	depth: Team["depth"],
	players: T[],
): Record<string, T[]> => {
	const playersByPid = groupByUnique(players, getPlayerPid);
	const entries = Object.entries(depth as Record<string, number[]>);
	return Object.fromEntries(
		entries.map(([pos, depthPids]) => [
			pos,
			orderByDepth(depthPids, players, playersByPid),
		]),
	);
};

export default getDepthPlayers;
