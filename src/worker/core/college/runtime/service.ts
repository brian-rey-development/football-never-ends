import { CollegeStream, deriveSeed } from "@fne/kernel";
import type { CollegeRoster, CollegeSeason, CollegeTeam } from "@fne/college";
import type { Player } from "../../../../common/types/player.ts";
import {
	getCollegePlayer,
	readAllRecords,
	readCollegePlayers,
	readRecord,
} from "../io/db.ts";
import {
	withSeededStream,
	buildSchedule,
	type ScheduledGame,
	decodeWeek,
	type WeekResult,
} from "@fne/college";
import { leagueCollegeSeed } from "../io/seed.ts";
// What the league worker may ask of the college league. A worker on the far side of a message channel will implement the same type.
export type CollegeService = {
	getPlayer: (pid: number) => Promise<Player | undefined>;
	getPlayers: (pids: readonly number[]) => Promise<Player[]>;
	getTeams: () => Promise<CollegeTeam[]>;
	getRoster: (season: number) => Promise<CollegeRoster | undefined>;
	// What the user has seen of a season: standings, rankings, leaders, postseason and awards
	getSeason: (season: number) => Promise<CollegeSeason | undefined>;
	getWeek: (season: number, week: number) => Promise<WeekResult | undefined>;
	// The regular season games of a season, played or not, as the season draws them from the programs it starts with
	getSchedule: (season: number) => Promise<ScheduledGame[]>;
};

const getWeek = async (season: number, week: number) => {
	const record = await readRecord("collegeWeeks", [season, week]);
	return record && decodeWeek(record);
};

const getTeams = async () =>
	(await readAllRecords("collegeTeams")).sort((a, b) => a.ctid - b.ctid);

const getSchedule = async (season: number) => {
	const teams = await getTeams();
	return withSeededStream(
		deriveSeed(leagueCollegeSeed(), season, CollegeStream.schedule),
		(rng) => buildSchedule(rng, teams),
	);
};

export const inlineService: CollegeService = {
	getPlayer: getCollegePlayer,
	getPlayers: readCollegePlayers,
	getTeams,
	getRoster: (season) => readRecord("collegeRosters", season),
	getSeason: (season) => readRecord("collegeSeasons", season),
	getWeek,
	getSchedule,
};
