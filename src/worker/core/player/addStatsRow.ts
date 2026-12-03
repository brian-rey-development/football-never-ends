import stats from "./stats.ts";
import helpers from "../../util/helpers.ts";
import type {
	PlayerStats,
	PlayerWithoutKey,
} from "../../../common/types/player.ts";
import { statsRowIsCurrent } from "./statsRowIsCurrent.ts";

const fillKeys = (
	row: Record<string, unknown>,
	keys: readonly string[],
	makeValue: () => unknown,
) => {
	for (const key of keys) {
		row[key] = makeValue();
	}
};

const emptyStatsRow = (tid: number, season: number, playoffs: boolean) => {
	const statsRow: Record<string, unknown> = {
		playoffs,
		season,
		tid,
		yearsWithTeam: 1,
	};

	fillKeys(statsRow, stats.derived, () => 0);
	fillKeys(statsRow, stats.raw, () => 0);
	// Will be set to [max, gid] later. Needs to be null rather than undefined so it persists in JSON, otherwise player.formatAll career totals will not know about these fields.
	fillKeys(statsRow, stats.max, () => null);
	// Will get one entry per position
	fillKeys(statsRow, stats.byPos ?? [], () => []);

	return statsRow;
};

const getYearsWithTeam = (p: PlayerWithoutKey, season: number) => {
	const prevStats = p.stats.findLast((row) => !row.playoffs);
	const continues =
		prevStats && prevStats.season === season - 1 && prevStats.tid === p.tid;
	return continues ? prevStats.yearsWithTeam + 1 : 1;
};

/**
 * Add a new row of stats to the playerStats database.
 *
 * A row contains stats for unique values of (pid, team, season, playoffs). So new rows need to be added when a player joins a new team, when a new season starts, or when a player's team makes the playoffs. The team ID in p.tid and player ID in p.pid will be used in the stats row, so if a player is changing teams, update p.tid before calling this.
 *
 * `p.stats` and `p.statsTids` are mutated to reflect the new row, but `p` is NOT saved to the database! So make sure you do that after calling this function. (Or before would be fine too probably, it'd still get marked dirty and flush from cache).
 *
 * @memberOf core.player
 * @param {Object} p Player object.
 * @param {=boolean} playoffs Is this stats row for the playoffs or not? Default false.
 */
const addStatsRow = (
	p: PlayerWithoutKey,
	season: number,
	playoffs: boolean,
) => {
	// Never add duplicate row, such as player being signed as FA by team who released him
	if (statsRowIsCurrent(p.stats.at(-1), p.tid, playoffs)) {
		return;
	}

	const statsRow = emptyStatsRow(p.tid, season, playoffs);
	p.statsTids.push(p.tid);
	p.statsTids = Array.from(new Set(p.statsTids));
	statsRow.yearsWithTeam = getYearsWithTeam(p, season);
	// This ignores conflicts and assumes p.jerseyNumber is already defined. If that's a problem, call genJerseyNumber before calling addStatsRow
	statsRow.jerseyNumber = helpers.getJerseyNumber(p);

	p.stats.push(statsRow as PlayerStats);
};

export default addStatsRow;
