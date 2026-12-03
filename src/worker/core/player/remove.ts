import { idb } from "../../db/idb.ts";
import { PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";

const hasRelativeAndMutate = (p: Player, pids: Set<number>) => {
	if (!p.relatives) {
		return false;
	}

	const has = p.relatives.some((relative) => pids.has(relative.pid));
	if (has) {
		p.relatives = p.relatives.filter((relative) => !pids.has(relative.pid));
	}
	return has;
};

const removeRelativesFromCache = async (pidsSet: Set<number>) => {
	const players = await idb.cache.players.getAll();
	for (const p of players) {
		if (!pidsSet.has(p.pid) && hasRelativeAndMutate(p, pidsSet)) {
			await idb.cache.players.put(p);
		}
	}
};

const removeRelativesFromRetired = async (pidsSet: Set<number>) => {
	for await (const cursor of idb.league
		.transaction("players", "readwrite")
		.store.index("tid")
		.iterate(PLAYER.RETIRED)) {
		const p = cursor.value;
		if (!pidsSet.has(p.pid) && hasRelativeAndMutate(p, pidsSet)) {
			await cursor.update(p);
		}
	}
};

const remove = async (pids: number[]) => {
	if (pids.length === 0) {
		return;
	}

	for (const pid of pids) {
		await idb.cache.players.delete(pid);
	}

	// Also remove any relatives
	const pidsSet = new Set(pids);
	await removeRelativesFromCache(pidsSet);
	await removeRelativesFromRetired(pidsSet);
};

export default remove;
