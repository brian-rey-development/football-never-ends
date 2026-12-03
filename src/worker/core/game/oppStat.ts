import { ADVANCED_RAW_STAT_SET } from "@fne/football";

// Team season rows made before an upgrade lack the opponent versions of new stats, so advanced ones are started here instead of being skipped for the rest of the season
export const hasOppStat = (
	teamStats: Record<string, unknown>,
	key: string,
	oppKey: string,
) => {
	if (ADVANCED_RAW_STAT_SET.has(key)) {
		teamStats[oppKey] ??= 0;
	}
	return teamStats[oppKey] !== undefined;
};
