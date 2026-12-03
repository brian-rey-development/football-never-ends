import {
	processPlayerStats as processPlayerStatsCommon,
	statFunctions,
} from "../../common/processPlayerStats.ts";
import type { PlayerStatsToProcess } from "../../common/types/player.ts";
import g from "./g.ts";

export const processPlayerStats = <Stat extends string>(
	ps: PlayerStatsToProcess,
	stats: Iterable<Stat>,
	bornYear?: number,
) => {
	return processPlayerStatsCommon(ps, stats, bornYear, () =>
		g.get("fantasyPoints"),
	);
};

export const derivedPlayerStatKeys = Object.keys(statFunctions);
