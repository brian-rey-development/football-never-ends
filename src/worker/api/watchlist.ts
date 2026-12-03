import college from "../core/college/index.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import local from "../util/local.ts";
import { toUI } from "../util/toUI.ts";
import type { Player } from "../../common/types/player.ts";
import { maxBy } from "../../common/utils.ts";
import {
	clearCollegeWatch,
	restoreCollegeWatch,
	watchCollegePlayers,
} from "./collegeEdits.ts";

const getUpdateWatch = (players: Player[]) => {
	const updateWatch: Record<number, number> = {};
	for (const p of players) {
		updateWatch[p.pid] = p.watch ?? 0;
	}
	return updateWatch;
};

const clearWatchList = async (type: "all" | number) => {
	const players = await idb.merged.players.getAll({ watch: true });

	const toUndo = new Map<number, number>();

	for (const p of players) {
		if (type === "all" || p.watch === type) {
			toUndo.set(p.pid, p.watch!);
			delete p.watch;
			await idb.cache.players.put(p);
		}
	}
	const collegeWatch = await clearCollegeWatch(type);
	const collegeCleared = Object.fromEntries(
		Object.keys(collegeWatch).map((pid) => [pid, 0]),
	);

	await Promise.all([
		toUI("crossTabEmit", [
			["updateWatch", { ...getUpdateWatch(players), ...collegeCleared }],
		]),
		toUI("realtimeUpdate", [["playerMovement", "watchList"]]),
	]);

	return local.undoLog.add(async () => {
		const players = await idb.merged.players.getAll({
			pids: Array.from(toUndo.keys()),
		});
		await restoreCollegeWatch(collegeWatch);

		for (const p of players) {
			const watch = toUndo.get(p.pid);
			if (watch !== undefined) {
				p.watch = watch;
				await idb.cache.players.put(p);
			}
		}

		void Promise.all([
			toUI("crossTabEmit", [
				["updateWatch", { ...getUpdateWatch(players), ...collegeWatch }],
			]),
			toUI("realtimeUpdate", [["playerMovement", "watchList"]]),
		]);

		return true;
	}, ["leagueChange"]);
};

const getPlayerWatch = async (pid: number) => {
	if (Number.isNaN(pid)) {
		return 0;
	}

	let p;
	if (local.exhibitionGamePlayers) {
		p = local.exhibitionGamePlayers[pid];
		if (!p) {
			return 0;
		}
	} else {
		p = await idb.cache.players.get(pid);
	}

	if (p) {
		return p.watch ?? 0;
	}
	const p2 = await idb.merged.players.get(pid);
	if (p2) {
		return p2.watch ?? 0;
	}

	return (await college.userPlayers.get(pid))?.watch ?? 0;
};

const emitCollegeWatch = async (watchByPid: Record<number, number>) => {
	if (Object.keys(watchByPid).length === 0) {
		return;
	}
	await Promise.all([
		toUI("crossTabEmit", [["updateWatch", watchByPid]]),
		toUI("realtimeUpdate", [["playerMovement", "watchList"]]),
	]);
};

const updatePlayerWatch = async ({
	pid,
	watch,
}: {
	pid: number;
	watch: number;
}) => {
	let p;
	if (local.exhibitionGamePlayers) {
		p = local.exhibitionGamePlayers[pid];
		if (!p) {
			return;
		}
	} else {
		p = await idb.merged.players.get(pid);
	}

	if (p) {
		if (
			watch < 1 ||
			(!local.exhibitionGamePlayers && watch > g.get("numWatchColors"))
		) {
			delete p.watch;
		} else {
			p.watch = watch;
		}
		if (!local.exhibitionGamePlayers) {
			await idb.cache.players.put(p);
			await Promise.all([
				toUI("crossTabEmit", [["updateWatch", getUpdateWatch([p])]]),
				toUI("realtimeUpdate", [["playerMovement", "watchList"]]),
			]);
		}
	} else if (!local.exhibitionGamePlayers) {
		await emitCollegeWatch(await watchCollegePlayers([pid], watch));
	}
};

const getPlayersNextWatch = (players: Player[]) => {
	const watchCounts = new Map<number, number>();
	for (const p of players) {
		const watch = p.watch ?? 0;
		const count = watchCounts.get(watch) ?? 0;
		watchCounts.set(watch, count + 1);
	}
	const mostCommonCurrentWatch = maxBy(
		Array.from(watchCounts.entries()),
		1,
	)![0];

	const nextWatch =
		(mostCommonCurrentWatch + 1) % (g.get("numWatchColors") + 1);

	if (nextWatch === 0) {
		return undefined;
	}

	return nextWatch;
};

const updatePlayersWatch = async ({
	pids,
	watch,
}: {
	pids: number[];
	watch?: number;
}) => {
	// Need to get all players to see what the new watch value should be!
	const players = await idb.merged.players.getAll({
		pids: Array.from(new Set(pids)),
	});
	const collegePlayers = await college.userPlayers.getAll(
		Array.from(new Set(pids)),
	);

	if (players.length === 0 && collegePlayers.length === 0) {
		return;
	}

	let nextWatch = watch ?? getPlayersNextWatch([...players, ...collegePlayers]);
	if (nextWatch === 0) {
		// If we're clearing the watch list, watch value is 0, but we want to make it undefined in player object
		nextWatch = undefined;
	}

	for (const p of players) {
		// Only update players who changed
		if (p.watch !== nextWatch) {
			if (nextWatch === undefined) {
				delete p.watch;
			} else {
				p.watch = nextWatch;
			}
			await idb.cache.players.put(p);
		}
	}
	const collegeWatch = await watchCollegePlayers(
		collegePlayers.map((p) => p.pid),
		nextWatch ?? 0,
	);

	await Promise.all([
		toUI("crossTabEmit", [
			["updateWatch", { ...getUpdateWatch(players), ...collegeWatch }],
		]),
		toUI("realtimeUpdate", [["playerMovement", "watchList"]]),
	]);
};

export const watchlistApi = {
	clearWatchList,
	getPlayerWatch,
	updatePlayerWatch,
	updatePlayersWatch,
};

type WatchlistApi = typeof watchlistApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends WatchlistApi {}
}
