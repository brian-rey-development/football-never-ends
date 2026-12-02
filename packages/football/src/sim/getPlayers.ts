import { POSITIONS } from "../constants.ts";
import type { Position } from "../types.ts";
import { keys } from "@fne/kernel";
import type { PlayerGameSim, PlayersOnField } from "./types.ts";

export const getPlayers = (
	playersOnField: PlayersOnField,
	positions: Position[] = POSITIONS,
): PlayerGameSim[] => {
	const players: PlayerGameSim[] = [];

	for (const pos of keys(playersOnField)) {
		if (positions.includes(pos) && playersOnField[pos]) {
			players.push(...playersOnField[pos]);
		}
	}

	return players;
};
