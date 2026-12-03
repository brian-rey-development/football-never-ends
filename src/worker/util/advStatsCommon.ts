import { idb } from "../db/idb.ts";
import type { Player } from "../../common/types/player.ts";
import { groupByUnique } from "../../common/utils.ts";
import { last } from "@fne/kernel";
import { statsRowIsCurrent } from "../core/player/statsRowIsCurrent.ts";
import { processPlayerStats } from "./processPlayerStats.ts";

type PlayerStat = (typeof PLAYER_STATS)[number];

export type AdvStatsPlayer = {
	allLeagueTeam?: number;
	pid: number;
	ratings: {
		pos: string;
	};
	stats: Record<PlayerStat, number>;
	tid: number;
};

export const advStatsSave = async (
	players: Pick<AdvStatsPlayer, "pid">[],
	playersRaw: Player[],
	updatedStats: Record<string, number[] | number[][]>,
) => {
	const playersByPid = groupByUnique(playersRaw, (p) => p.pid);
	const playersToSave = [];
	const keys = Object.keys(updatedStats);
	for (const [i, { pid }] of players.entries()) {
		const p = playersByPid[pid];

		if (p) {
			const ps = p.stats.at(-1);

			if (ps) {
				// Advanced stats are written by dynamic keys, so treat the row as a generic record
				const psRecord: Record<string, unknown> = ps;
				for (const key of keys) {
					if (!Number.isNaN(updatedStats[key]![i])) {
						psRecord[key] = updatedStats[key]![i];
					}
				}

				playersToSave.push(p);
			}
		}
	}
	await idb.cache.players.putAll(playersToSave);
};

const PLAYER_STATS = [
	"gp",
	"gs",
	"pss",
	"pssYds",
	"pssAdjYdsPerAtt",
	"rus",
	"rusYds",
	"rusYdsPerAtt",
	"rec",
	"recYds",
	"defSk",
	"defFmbRec",
	"defFmbFrc",
	"defInt",
	"defPssDef",
	"defIntTD",
	"defFmbTD",
	"defTck",
	"prTD",
	"krTD",
	"fg0",
	"fg20",
	"fg30",
	"fg40",
	"fg50",
	"fga0",
	"fga20",
	"fga30",
	"fga40",
	"fga50",
	"xp",
	"xpa",
	"pnt",
	"pntYds",
	"pntBlk",
	"pbw",
	"pba",
	"pbwr",
	"rbw",
	"rba",
	"rbwr",
] as const;

// Since WAR uses current team's stats rather than mergedStats, we can avoid a player.formatAll call
export const getPlayers = async (playoffs: boolean) => {
	const playersRaw = await idb.cache.players.indexGetAll("playersByTid", [
		0, // Active players have tid >= 0
		Infinity,
	]);

	const players: AdvStatsPlayer[] = [];
	for (const p of playersRaw) {
		const ps = p.stats.at(-1);

		// Ignore players with no stats row, such as players signed/traded who haven't played a game yet, since we don't call addStatsRow when joining the roster now
		if (!ps || !statsRowIsCurrent(ps, p.tid, playoffs)) {
			continue;
		}

		const processed = processPlayerStats(ps, PLAYER_STATS);
		// A stat the row never tracked stays NaN, which the save step skips
		const stats = Object.fromEntries(
			PLAYER_STATS.map((stat) => [stat, processed[stat] ?? Number.NaN]),
		) as Record<PlayerStat, number>;
		players.push({
			pid: p.pid,
			ratings: { pos: last(p.ratings).pos },
			stats,
			tid: p.tid,
		});
	}

	return { players, playersRaw };
};
