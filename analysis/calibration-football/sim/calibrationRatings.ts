import { POSITIONS, type Position } from "@fne/football";
import { idb } from "../../../src/worker/db/idb.ts";
import type { GameSim } from "@fne/football/sim";
import { playerKey } from "./calibrationPlays.ts";
import { ratingKey, type PlayerRatings } from "../ratingLinks.ts";

const isPosition = (pos: string): pos is Position =>
	POSITIONS.some((p) => p === pos);

export const readTha = async (): Promise<ReadonlyMap<number, number>> => {
	const players = await idb.cache.players.getAll();
	const entries = players.flatMap((p) => {
		const latest = p.ratings.at(-1);
		const tha = latest && "tha" in latest ? latest.tha : undefined;
		return typeof tha === "number" ? [[p.pid, tha] as const] : [];
	});
	return new Map(entries);
};

export const recordRatings = (
	ratings: Map<string, PlayerRatings>,
	sim: GameSim,
	setIndex: number,
	blocks: readonly [number, number],
	tha: ReadonlyMap<number, number>,
) => {
	for (const [side, t] of sim.team.entries()) {
		for (const p of t.player) {
			const key = ratingKey(playerKey(setIndex, p.id), blocks[side]!);
			if (ratings.has(key)) {
				continue;
			}
			ratings.set(key, {
				ovr: isPosition(p.pos) ? p.ovrs[p.pos] : undefined,
				tha: tha.get(p.id),
				rbOvr: p.ovrs.RB,
				rushing: p.compositeRating.rushing,
			});
		}
	}
};
