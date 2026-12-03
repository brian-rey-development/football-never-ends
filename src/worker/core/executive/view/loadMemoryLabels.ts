import type { EventBBGM } from "../../../../common/types/events.ts";
import type { Executive } from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import type { MemoryLabels } from "./publicProfile.ts";

type Picks = Map<number, { season: number | string; round: number }>;

const unique = (lists: readonly (readonly number[])[]) => [
	...new Set(lists.flat()),
];

const readPlayerNames = async (pids: readonly number[]) => {
	if (pids.length === 0) {
		return new Map<number, string>();
	}
	const found = await idb.merged.players.getAll(
		{ pids },
		{ map: (p) => [p.pid, `${p.firstName} ${p.lastName}`] as const },
	);
	return new Map(found);
};

const readPicks = async (dpids: readonly number[]) => {
	const picks: Picks = new Map();
	for (const dpid of dpids) {
		const dp = await idb.cache.draftPicks.get(dpid);
		if (dp) {
			picks.set(dpid, { season: dp.season, round: dp.round });
		}
	}
	return picks;
};

// A pick leaves the store once it is used, and a player can be deleted, but the
// trade that moved them logged both
const tradeAssets = (event: EventBBGM | undefined) =>
	event?.type === "trade" ? (event.teams ?? []).flatMap((t) => t.assets) : [];

const unlabelledTradeEids = (
	gm: Executive,
	names: ReadonlyMap<number, string>,
	picks: Picks,
) =>
	new Set(
		gm.memories.flatMap((m) =>
			m.eventEid !== undefined &&
			(m.pids.some((pid) => !names.has(pid)) ||
				m.dpids.some((dpid) => !picks.has(dpid)))
				? [m.eventEid]
				: [],
		),
	);

const fillFromTrades = async (
	gm: Executive,
	names: Map<number, string>,
	picks: Picks,
) => {
	for (const eid of unlabelledTradeEids(gm, names, picks)) {
		for (const asset of tradeAssets(await idb.merged.events.get(eid))) {
			if ("pid" in asset && !names.has(asset.pid)) {
				names.set(asset.pid, asset.name);
			} else if ("dpid" in asset && !picks.has(asset.dpid)) {
				picks.set(asset.dpid, { season: asset.season, round: asset.round });
			}
		}
	}
};

export const loadMemoryLabels = async (
	gm: Executive,
): Promise<MemoryLabels> => {
	const names = await readPlayerNames(unique(gm.memories.map((m) => m.pids)));
	const picks = await readPicks(unique(gm.memories.map((m) => m.dpids)));
	await fillFromTrades(gm, names, picks);
	return { players: names, picks };
};
