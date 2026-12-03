import { PLAYER_STATS_TABLES } from "../../common/statsTables.ts";
import { csvFormatRows } from "d3-dsv";
import type { BoxScorePlayer, Game } from "../../common/types/game.ts";
import type { PlayerStatAttr } from "../../common/types/playerFormat.ts";
import {
	GAME_ACRONYM,
	PHASE,
	PHASE_TEXT,
	getPlayerStatsTableStats,
} from "../../common/constants.ts";
import { RATINGS, POSITIONS, PLAYER_GAME_STATS } from "@fne/football";
import { processPlayerStats } from "../util/processPlayerStats.ts";
import { idb } from "../db/idb.ts";
import { getActiveSeasonSelector } from "../db/merged/players.ts";
import g from "../util/g.ts";
import type { Player } from "../../common/types/player.ts";
import { extraRatings } from "../views/playerRatings.ts";
import getWinner from "../../common/getWinner.ts";
import formatScoreWithShootout from "../../common/formatScoreWithShootout.ts";
import { getCol } from "../../common/getCol.ts";
import { getCols } from "../../common/getCols.ts";
import { exportCollege } from "../core/college/index.ts";
import getName from "../core/league/getName.ts";
import { loadAbbrevs } from "../core/player/format/index.ts";
import { createFormatter } from "../core/player/format/index.ts";

// Like d3-dsv, which leaves missing values empty and writes the rest as strings
const csvCells = (row: unknown[]) =>
	row.map((cell) => (cell === undefined || cell === null ? "" : String(cell)));

// exportPlayerAveragesCsv(2015) - just 2015 stats
// exportPlayerAveragesCsv("all") - all stats
const exportPlayerAveragesCsv = async (season: number | "all") => {
	const ratings = [...RATINGS, ...extraRatings];

	let stats: PlayerStatAttr[] = [];

	for (const table of Object.values(PLAYER_STATS_TABLES)) {
		if (table) {
			stats.push(
				...getPlayerStatsTableStats(table.stats).filter((stat) => {
					if (stat.endsWith("Max")) {
						return false;
					}

					return true;
				}),
			);
		}
	}

	// Ugh
	const shotLocationsGetCols = (cols: string[]) => {
		const colNames: string[] = [];
		const overrides: Record<string, string> = {
			"stat:fgAtRim": "AtRimFG",
			"stat:fgaAtRim": "AtRimFGA",
			"stat:fgpAtRim": "AtRimFGP",
			"stat:fgLowPost": "LowPostFG",
			"stat:fgaLowPost": "LowPostFGA",
			"stat:fgpLowPost": "LowPostFGP",
			"stat:fgMidRange": "MidRangeFG",
			"stat:fgaMidRange": "MidRangeFGA",
			"stat:fgpMidRange": "MidRangeFGP",
		};
		for (const col of cols) {
			if (overrides[col]) {
				colNames.push(overrides[col]);
			} else {
				const col2 = getCol(col);
				colNames.push(col2.title);
			}
		}

		return colNames;
	};

	stats = Array.from(new Set(stats));
	const columns = [
		"pid",
		"Name",
		"Pos",
		"DraftPick",
		"Age",
		"Salary",
		"Team",
		"Season",
		...shotLocationsGetCols(stats.map((stat) => `stat:${stat}`)),
		"Ovr",
		"Pot",
		...getCols(RATINGS.map((rating) => `rating:${rating}`)).map(
			(col) => col.title,
		),
		...getCols(
			extraRatings.length
				? ["ovr", "pot"].flatMap((prefix) =>
						POSITIONS.map((pos) => `rating:${prefix}${pos}`),
					)
				: [],
		).map((col) => col.title),
	];
	const formatOptions = {
		attrs: ["pid", "name", "age", "draft", "salary"],
		ratings: ["pos", "ovr", "pot", ...ratings],
		stats: ["abbrev", ...stats],
		mergeStats: "totOnly",
	} as const;

	// One set of abbrevs, shared by the formatters for every season
	const abbrevs = await loadAbbrevs(
		season === "all" ? formatOptions : { ...formatOptions, season },
	);
	const createSeasonFormatter = (season2: number) =>
		createFormatter({ ...formatOptions, season: season2 }, abbrevs);
	const seasonFormatters = new Map<
		number,
		ReturnType<typeof createSeasonFormatter>
	>();

	// One row for each season the player has stats in. This runs while reading players, so the full player objects are not all held in memory at once.
	const getRows = (pRaw: Player) => {
		const seasons =
			season === "all"
				? new Set(pRaw.stats.map((row) => row.season))
				: [season];

		const rows = [];
		for (const s of seasons) {
			const formatPlayer = seasonFormatters.getOrInsertComputed(
				s,
				createSeasonFormatter,
			);
			const p = formatPlayer(pRaw);
			if (!p) {
				continue;
			}

			rows.push({
				season: s,
				row: [
					p.pid,
					p.name,
					p.ratings.pos,
					p.draft.round > 0 && p.draft.pick > 0
						? (p.draft.round - 1) * g.get("numActiveTeams") + p.draft.pick
						: "",
					p.age,
					p.salary,
					p.stats.abbrev,
					s,
					...stats.map((stat) => p.stats[stat]),
					p.ratings.ovr,
					p.ratings.pot,
					...RATINGS.map((rating) => p.ratings[rating]),
					...(extraRatings.length
						? (["ovrs", "pots"] as const).flatMap((type) =>
								// In sports with extraRatings, POSITIONS are the keys of ovrs/pots
								(POSITIONS as (keyof typeof p.ratings.ovrs)[]).map(
									(pos) => p.ratings[type][pos],
								),
							)
						: []),
				],
			});
		}
		return rows;
	};

	const rowsByPlayer = await idb.merged.players.getAll(
		season === "all"
			? { activeAndRetired: true }
			: getActiveSeasonSelector(season),
		{ map: getRows },
	);

	// Group rows by season
	const rowsBySeason = new Map<number, unknown[][]>();
	for (const playerRows of rowsByPlayer) {
		for (const { season, row } of playerRows) {
			rowsBySeason.getOrInsert(season, []).push(row);
		}
	}
	const rows = Array.from(rowsBySeason)
		.sort(([a], [b]) => a - b)
		.flatMap(([, seasonRows]) => seasonRows);

	return csvFormatRows([columns, ...rows.map(csvCells)]);
};

const PLAYER_GAME_CSV_STATS = Array.from(
	new Set(Object.values(PLAYER_GAME_STATS).flatMap((table) => table.stats)),
);

const PLAYER_GAME_CSV_COLUMNS = [
	"gid",
	"pid",
	"Name",
	"Pos",
	"Team",
	"Opp",
	"Score",
	"WL",
	"Season",
	"Playoffs",
	...PLAYER_GAME_CSV_STATS,
];

type CsvGame = Pick<Game, "gid" | "playoffs" | "season" | "teams">;
type AbbrevOf = (tid: number) => string | undefined;

// The cells every player of one side shares: teams, score, result and game
const sideCsvCells = (game: CsvGame, i: 0 | 1, abbrevOf: AbbrevOf) => {
	const j = i === 0 ? 1 : 0;
	const [t, t2] = [game.teams[i], game.teams[j]];
	const winner = getWinner(game.teams);
	const result = winner === i ? "W" : winner === j ? "L" : "T";
	return [
		abbrevOf(t.tid),
		abbrevOf(t2.tid),
		formatScoreWithShootout(t, t2),
		result,
		game.season,
		game.playoffs,
	];
};

const playerGameCsvRow = (
	gid: number,
	sideCells: unknown[],
	p: BoxScorePlayer,
) => {
	const processed = processPlayerStats(p, PLAYER_GAME_CSV_STATS);
	const stats = PLAYER_GAME_CSV_STATS.map((stat) => processed[stat]);
	return [gid, p.pid, p.name, p.pos, ...sideCells, ...stats];
};

// One row per player in a saved box score, with the stats of the player game log
export const playerGameCsvRows = (game: CsvGame, abbrevOf: AbbrevOf) =>
	([0, 1] as const).flatMap((i) => {
		const cells = sideCsvCells(game, i, abbrevOf);
		return game.teams[i].players.map((p) =>
			playerGameCsvRow(game.gid, cells, p),
		);
	});

// exportPlayerGamesCsv(2015) - just 2015 games
// exportPlayerGamesCsv("all") - all games
const gamesOf = (season: number | "all") => {
	const store = idb.league.transaction("games").store;
	return season === "all"
		? store.iterate()
		: store.index("season").iterate(IDBKeyRange.only(season));
};

const exportPlayerGamesCsv = async (season: number | "all") => {
	await idb.cache.flush();

	const abbrevOf = (tid: number) => g.get("teamInfoCache")[tid]?.abbrev;
	const rows = [];
	for await (const cursor of gamesOf(season)) {
		rows.push(...playerGameCsvRows(cursor.value, abbrevOf));
	}

	return csvFormatRows([PLAYER_GAME_CSV_COLUMNS, ...rows.map(csvCells)]);
};

const getExportFilename = async (type: "league" | "players") => {
	const leagueName = (await getName()).replace(/[^\da-z]/gi, "_");

	if (type === "league") {
		const phase = g.get("phase");
		const season = g.get("season");
		const userTid = g.get("userTid");

		let filename = `${GAME_ACRONYM}_${leagueName}_${g.get(
			"season",
		)}_${PHASE_TEXT[phase].replace(/[^\da-z]/gi, "_")}`;

		if (
			phase === PHASE.REGULAR_SEASON ||
			phase === PHASE.AFTER_TRADE_DEADLINE
		) {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[userTid, season],
			);
			if (teamSeason) {
				filename += `_${teamSeason.won}-${teamSeason.lost}`;
			}
		}

		if (phase === PHASE.PLAYOFFS) {
			const playoffSeries = await idb.cache.playoffSeries.get(season);
			if (playoffSeries) {
				const rnd = playoffSeries.currentRound;
				if (rnd < 0) {
					filename += "_Play-In";
				} else if (playoffSeries.series.length > 0) {
					filename += `_Round_${playoffSeries.currentRound + 1}`;

					// Find the latest playoff series with the user's team in it
					const roundSeries = playoffSeries.series[rnd];
					if (roundSeries) {
						for (const series of roundSeries) {
							if (series.home.tid === userTid) {
								if (series.away) {
									filename += `_${series.home.won}-${series.away.won}`;
								} else {
									filename += "_bye";
								}
							} else if (series.away?.tid === userTid) {
								filename += `_${series.away.won}-${series.home.won}`;
							}
						}
					}
				}
			}
		}

		return `${filename}.json`;
	} else if (type === "players") {
		return `${GAME_ACRONYM}_players_${leagueName}_${g.get("season")}.json`;
	}

	throw new Error("Not implemented");
};

export const exportsApi = {
	exportPlayerAveragesCsv,
	exportPlayerGamesCsv,
	getExportFilename,
	exportCollege,
};

type ExportsApi = typeof exportsApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends ExportsApi {}
}
