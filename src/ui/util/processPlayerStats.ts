import { processPlayerStats as processPlayerStatsCommon } from "../../common/processPlayerStats.ts";
import type { PlayerStatsToProcess } from "../../common/types/player.ts";
import { local } from "./local.ts";

export const processPlayerStats = <Stat extends string>(
	ps: PlayerStatsToProcess,
	stats: Stat[],
	bornYear?: number,
) => {
	return processPlayerStatsCommon(
		ps,
		stats,
		bornYear,
		() => local.getState().fantasyPoints,
	);
};
