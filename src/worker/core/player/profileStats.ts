import { PLAYER_STATS_TABLES } from "../../../common/statsTables.ts";
import { getPlayerStatsTableStats } from "../../../common/constants.ts";
import type { PlayerStatAttr } from "../../../common/types/playerFormat.ts";

export const getPlayerProfileStats = () => {
	const stats = new Set<PlayerStatAttr>();
	for (const info of Object.values(PLAYER_STATS_TABLES)) {
		for (const stat of getPlayerStatsTableStats(info.stats)) {
			stats.add(stat);
		}
	}

	return Array.from(stats);
};
