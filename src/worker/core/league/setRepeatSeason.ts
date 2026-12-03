import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import setGameAttributes from "./setGameAttributes.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import type { Player } from "../../../common/types/player.ts";
import { PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import { getContractSummaryOrThrow } from "../contract/index.ts";
import genPicks from "../draft/genPicks.ts";
import updateValues from "../player/updateValues.ts";

type RepeatSeason = NonNullable<GameAttributesLeague["repeatSeason"]>;
type RosterSnapshot = Extract<
	RepeatSeason,
	{ type: "playersAndRosters" }
>["players"];

const snapshotRosters = (allPlayers: Player[]) => {
	const players: RosterSnapshot = {};
	for (const p of allPlayers) {
		if (p.tid >= PLAYER.FREE_AGENT) {
			players[p.pid] = {
				tid: p.tid,
				contract: helpers.deepCopy(getContractSummaryOrThrow(p)),
				injury: helpers.deepCopy(p.injury),
			};
		}
	}
	return players;
};

const getRepeatSeason = (
	type: "players" | "playersAndRosters" | "disabled",
	allPlayers: Player[],
): RepeatSeason | undefined => {
	const startingSeason = g.get("season");
	if (type === "playersAndRosters") {
		const players = snapshotRosters(allPlayers);
		return { type, startingSeason, players };
	}
	return type === "players" ? { type, startingSeason } : undefined;
};

const setRepeatSeason = async (
	type: "players" | "playersAndRosters" | "disabled",
) => {
	const allPlayers = await idb.cache.players.getAll();
	await setGameAttributes({ repeatSeason: getRepeatSeason(type, allPlayers) });

	// This will delete/create draft picks, as appropriate. With repeatSeason, we want no draft picks available to trade.
	await genPicks();

	// Recompute player values, since with repeatSeason enabled, age and pot are ignored in player value
	for (const p of allPlayers) {
		await updateValues(p);
	}
	await idb.cache.players.putAll(allPlayers);
};

export default setRepeatSeason;
