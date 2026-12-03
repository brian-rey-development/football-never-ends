import stats from "./stats.ts";
import g from "../../util/g.ts";
import type { TeamStatsWithoutKey } from "../../../common/types/team.ts";

/**
 * Generate a new row of team stats.
 *
 * A row contains stats for unique values of (season, playoffs). So new rows need to be added when a new season starts or when a team makes the playoffs.
 *
 * @memberOf core.team
 * @param {=boolean} playoffs Is this stats row for the playoffs or not? Default false.
 * @return {Object} Team stats object.
 */
const genStatsRow = (
	tid: number,
	playoffs: boolean = false,
): TeamStatsWithoutKey => {
	const statsRow: Record<string, number> = {};
	for (const key of [...stats.derived, ...stats.raw]) {
		statsRow[key] = 0;
	}

	// Every raw stat was just set, which TypeScript cannot follow through the loop
	return Object.assign(
		{ playoffs, season: g.get("season"), tid },
		statsRow,
	) as TeamStatsWithoutKey;
};

export default genStatsRow;
