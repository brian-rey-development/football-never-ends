import { PLAYER } from "../../../common/constants.ts";
import { POSITION_COUNTS } from "@fne/football";
import { idb } from "../../db/idb.ts";
import { last } from "@fne/kernel";
import { ovr as playerOvr } from "@fne/football";
import pos from "../player/pos.ts";

// All non-retired players
const getLivePlayers = () =>
	idb.league
		.transaction("players")
		.store.index("tid")
		.getAll(IDBKeyRange.lowerBound(PLAYER.FREE_AGENT));

type LivePlayers = Awaited<ReturnType<typeof getLivePlayers>>;

const tallyPositions = (players: LivePlayers) => {
	const posCounts: Record<string, number> = {};
	const posOvrs: Record<string, number> = {};
	for (const p of players) {
		const r = last(p.ratings);

		// Dynamically recompute, to make dev easier when changing position formula
		const position = pos(r);
		const ovr = playerOvr(r, position);
		posCounts[position] = (posCounts[position] ?? 0) + 1;
		posOvrs[position] = (posOvrs[position] ?? 0) + ovr;
	}
	for (const position of Object.keys(posOvrs)) {
		posOvrs[position]! /= posCounts[position]!;
	}
	return { posCounts, posOvrs };
};

const printPositionTargets = (
	numPlayers: number,
	posCounts: Record<string, number>,
	posOvrs: Record<string, number>,
) => {
	const positionCountsTotal = Object.values(POSITION_COUNTS).reduce(
		(total, target) => total + target,
		0,
	);

	for (const [position, target] of Object.entries(POSITION_COUNTS)) {
		console.log(
			position,
			`${posCounts[position]} / ${Math.round(
				(numPlayers * target) / positionCountsTotal,
			)}`,
			Math.round(posOvrs[position]!),
		);
	}
};

const countPositions = async () => {
	const players = await getLivePlayers();
	const { posCounts, posOvrs } = tallyPositions(players);
	printPositionTargets(players.length, posCounts, posOvrs);
};

export default countPositions;
