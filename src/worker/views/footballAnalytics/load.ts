import type { AnalyticsTeam, StatTotals } from "@fne/football";
import type { Game } from "../../../common/types/game.ts";
import type { Player } from "../../../common/types/player.ts";
import type { TeamSeason } from "../../../common/types/team.ts";
import { idb } from "../../db/idb.ts";
import { getActiveSeasonSelector } from "../../db/merged/players.ts";
import type { TeamTotals } from "./teamMetrics.ts";

export type SeasonData = {
	teams: AnalyticsTeam[];
	seasons: TeamSeason[];
	totals: TeamTotals[];
	games: Game[];
	players: Player[];
};

const toTeam = (ts: TeamSeason): AnalyticsTeam => ({
	tid: ts.tid,
	abbrev: ts.abbrev,
	region: ts.region,
	name: ts.name,
	colors: ts.colors,
});

const regularTotals = async (
	tid: number,
	season: number,
): Promise<TeamTotals> => {
	const rows = await idb.merged.teamStats.getAll({ tid, season });
	const row = rows.find((r) => !r.playoffs);
	return { tid, totals: (row ?? {}) as StatTotals };
};

// Box scores feed the header on every tab. The player pool is the heavy read, so only the tabs that show players load it
export const loadSeason = async (
	season: number,
	withPlayers: boolean,
): Promise<SeasonData> => {
	const seasons = (await idb.merged.teamSeasons.getAll({ season })).toSorted(
		(a, b) => a.tid - b.tid,
	);
	const [totals, games, players] = await Promise.all([
		Promise.all(seasons.map((ts) => regularTotals(ts.tid, season))),
		idb.merged.games.getAll({ season }),
		withPlayers
			? idb.merged.players.getAll(getActiveSeasonSelector(season))
			: Promise.resolve([]),
	]);
	return { teams: seasons.map(toTeam), seasons, totals, games, players };
};
