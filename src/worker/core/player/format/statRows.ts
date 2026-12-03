import { PLAYER } from "../../../../common/constants.ts";
import { filterForCareerStats, notSummedKeys, sumStats } from "./statsSum.ts";
import type { MergeStats, StatsRow, StatsSeasonType } from "./types.ts";

type RowFilter = {
	season: number | undefined;
	tid?: number;
	playoffs: boolean;
	regularSeason: boolean;
	combined: boolean;
};

type SeasonInfo = {
	season: number;
	seasonType: StatsSeasonType;
	rows: StatsRow[];
};

// Only the rows of the season(s) and team in question
const filterRows = (
	playerStats: StatsRow[],
	{ season, tid, playoffs, regularSeason, combined }: RowFilter,
) =>
	playerStats.filter((ps) => {
		// Not sure why this is needed, but might fix an error someone reported
		if (!ps) {
			return false;
		}

		const seasonCheck = season === undefined || ps.season === season;
		const tidCheck = tid === undefined || ps.tid === tid;
		const playoffsCheck =
			(playoffs && ps.playoffs) || (regularSeason && !ps.playoffs) || combined;
		return seasonCheck && tidCheck && playoffsCheck;
	});

type Groups = { infos: SeasonInfo[]; byKey: Map<string, SeasonInfo> };

// Rows with 0 GP are skipped when merging stats rows, because if there is one row with 0 GP and another with >0 GP we don't want to create a TOT row, just emit the one row with >0 GP. But the row still makes a season info, otherwise a 0 GP row that is the latest one would be assumed to have all the stats of its season. See the "mergeStats totOnly when first row has >0 GP and second has 0 GP" test. Returns whether the season info was already there.
const addToSeasonInfo = (
	{ infos, byKey }: Groups,
	key: string,
	info: Omit<SeasonInfo, "rows">,
	row: StatsRow,
) => {
	let seasonInfo = byKey.get(key);
	const existed = seasonInfo !== undefined;
	if (!seasonInfo) {
		seasonInfo = { ...info, rows: [] };
		infos.push(seasonInfo);
		byKey.set(key, seasonInfo);
	}

	if (row.gp !== 0) {
		seasonInfo.rows.push(row);
	}
	return existed;
};

const addRegularOrPlayoffs = (groups: Groups, row: StatsRow) => {
	const key = JSON.stringify([row.season, row.playoffs]);
	const seasonType = row.playoffs ? "playoffs" : "regularSeason";
	return addToSeasonInfo(groups, key, { season: row.season, seasonType }, row);
};

const addCombined = (groups: Groups, row: StatsRow) => {
	const combinedRow = { ...row, playoffs: "combined" } as StatsRow;
	const info = { season: row.season, seasonType: "combined" } as const;
	addToSeasonInfo(groups, String(row.season), info, combinedRow);
};

type Grouped = { seasonInfos: SeasonInfo[]; thereAreRowsToMerge: boolean };

const groupBySeason = (rows: StatsRow[], flags: RowFilter): Grouped => {
	const groups: Groups = { infos: [], byKey: new Map() };
	let thereAreRowsToMerge = false;

	for (const row of rows) {
		if (flags.regularSeason || flags.playoffs) {
			const existed = addRegularOrPlayoffs(groups, row);
			thereAreRowsToMerge ||= existed;
		}

		if (flags.combined) {
			// Need to always activate this, so we go through the code path that returns from seasonInfo (with playoffs="combined") rather than raw rows
			thereAreRowsToMerge = true;
			addCombined(groups, row);
		}
	}

	return { seasonInfos: groups.infos, thereAreRowsToMerge };
};

// In combined mode, if all teams are the same (like same regular season and playoffs team), then keep the tid there
const mergedTid = (
	rowsToMerge: StatsRow[],
	seasonType: StatsSeasonType,
	mergeStats: MergeStats,
) => {
	if (mergeStats !== "totAndTeams" || seasonType !== "combined") {
		return PLAYER.TOT;
	}
	const firstTid = rowsToMerge[0]!.tid;
	return rowsToMerge.every((row) => row.tid === firstTid)
		? firstTid
		: PLAYER.TOT;
};

// Defaults from latest entry, for the keys that are not stats
const copyNotSummedKeys = (
	statSums: Record<string, StatsRow[string]>,
	rowsToMerge: StatsRow[],
	seasonType: StatsSeasonType,
	mergeStats: MergeStats,
) => {
	for (const attr of notSummedKeys) {
		statSums[attr] =
			attr === "tid" && mergeStats === "totAndTeams"
				? mergedTid(rowsToMerge, seasonType, mergeStats)
				: rowsToMerge.at(-1)![attr];
	}
};

// totAndTeams doesn't make sense for "combined" because the goal is to see the combined output
const keepsTeamRows = (seasonType: StatsSeasonType, mergeStats: MergeStats) =>
	mergeStats === "totAndTeams" && seasonType !== "combined";

// Merged playoffs can only happen with God Mode forcing a player to switch teams during playoffs
const getMerged = (
	rowsToMerge: StatsRow[],
	seasonType: StatsSeasonType,
	mergeStats: MergeStats,
) => {
	const rowsToSum = filterForCareerStats(rowsToMerge, seasonType, mergeStats);
	const statSums = sumStats(rowsToSum, rowsToMerge);
	copyNotSummedKeys(statSums, rowsToMerge, seasonType, mergeStats);
	const merged = statSums as StatsRow;

	// Either the individual stats rows and the merged row, or just the merged row with the individual team entries discarded
	return keepsTeamRows(seasonType, mergeStats)
		? [...rowsToMerge.map((row) => ({ ...row, hasTot: true })), merged]
		: [merged];
};

// Can't merge if there's only 1 row!
const hasNothingToMerge = (
	rows: StatsRow[],
	flags: RowFilter,
	mergeStats: MergeStats,
) => (mergeStats === "none" || rows.length <= 1) && !flags.combined;

/** The stats rows of a player that match the options, with the rows of a season on different teams merged into one if mergeStats says so. */
export const getPlayerStats = (
	playerStats: StatsRow[],
	flags: RowFilter,
	mergeStats: MergeStats,
) => {
	const rows = filterRows(playerStats, flags);
	if (hasNothingToMerge(rows, flags, mergeStats)) {
		return rows;
	}
	const grouped = groupBySeason(rows, flags);
	if (!grouped.thereAreRowsToMerge) {
		return rows;
	}
	return grouped.seasonInfos.flatMap((info) =>
		info.rows.length > 1
			? getMerged(info.rows, info.seasonType, mergeStats)
			: info.rows,
	);
};
