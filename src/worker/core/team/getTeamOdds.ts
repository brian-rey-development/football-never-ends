import { PHASE } from "../../../common/constants.ts";
import type { Team, TeamSeason } from "../../../common/types/team.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import addDaysToSchedule from "../season/addDaysToSchedule.ts";
import addLastDivRanks from "../season/addLastDivRanks.ts";
import getSchedule from "../season/getSchedule.ts";
import { genSchedule } from "../season/newSchedule.ts";
import { formatAll } from "../player/format/index.ts";
import { simTeamOdds } from "./teamOdds/simTeamOdds.ts";
import { getOvrOnDay, getOvrsByDay } from "./teamOdds/teamStrength.ts";
import type { OvrByDay, RemainingGame } from "./teamOdds/types.ts";

// Cheap enough to call when loading a view. If this is true, title odds may still be undefined for invalid playoff settings.
export const isTeamOddsAvailable = (season: number) => {
	return (
		season === g.get("season") &&
		g.get("phase") >= PHASE.PRESEASON &&
		g.get("numGamesPlayoffSeries", season).length > 0
	);
};

const loadPlayersByTid = async (season: number) => {
	const players = await formatAll(
		await idb.cache.players.indexGetAll("playersByTid", [0, Infinity]),
		{
			attrs: ["injury", "pid", "value", "tid"],
			ratings: ["ovr", "pos", "ovrs"],
			season,
			fuzz: true,
		},
	);
	return Map.groupBy(players, (p) => p.tid);
};

type PlayersByTid = Awaited<ReturnType<typeof loadPlayersByTid>>;

const buildOddsTeams = (
	activeTeamSeasons: TeamSeason[],
	playersByTid: PlayersByTid,
	teamsByTid: Map<number, Team>,
) => {
	const regularSeasonOvrs = new Map<number, OvrByDay>();
	const teams = activeTeamSeasons.map((teamSeason) => {
		const { tid } = teamSeason;
		const players = playersByTid.get(tid) ?? [];
		const t = teamsByTid.get(tid) ?? "default";
		regularSeasonOvrs.set(tid, getOvrsByDay(players, { playoffs: false, t }));
		return {
			clinchedPlayoffs: teamSeason.clinchedPlayoffs,
			playoffsOvrs: getOvrsByDay(players, { playoffs: true, t }),
			teamSeason,
		};
	});

	return { teams, regularSeasonOvrs };
};

type ScheduleGame = { awayTid: number; day: number; homeTid: number };

// Skips special games like the All-Star Game, which have negative tids
const getRemainingGames = (
	schedule: ScheduleGame[],
	regularSeasonOvrs: Map<number, OvrByDay>,
	today: number,
) => {
	const remainingGames: RemainingGame[] = [];
	for (const { awayTid, day, homeTid } of schedule) {
		const homeOvrs = regularSeasonOvrs.get(homeTid);
		const awayOvrs = regularSeasonOvrs.get(awayTid);
		if (homeOvrs && awayOvrs) {
			remainingGames.push({
				away: awayTid,
				awayOvr: getOvrOnDay(awayOvrs, day - today),
				home: homeTid,
				homeOvr: getOvrOnDay(homeOvrs, day - today),
			});
		}
	}
	return remainingGames;
};

const loadActiveTeams = async (season: number) => {
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[season], [season, "Z"]],
	);
	const teamsRaw = await idb.cache.teams.getAll();
	const teamsByTid = new Map(teamsRaw.map((t) => [t.tid, t]));
	const activeTeamSeasons = teamSeasons.filter(
		(teamSeason) => !teamsByTid.get(teamSeason.tid)?.disabled,
	);
	return { activeTeamSeasons, teamsByTid };
};

const getNumDaysUntilPlayoffs = (schedule: ScheduleGame[], today: number) => {
	const lastDay = schedule.at(-1)?.day;
	return lastDay === undefined ? 0 : lastDay - today + 1;
};

const loadOddsInputs = async (season: number, phase: number) => {
	const { activeTeamSeasons: teamSeasons, teamsByTid } =
		await loadActiveTeams(season);
	const schedule = await getRegularSeasonSchedule({ phase, teamSeasons });
	const today = schedule[0]?.day ?? 0;

	const playersByTid = await loadPlayersByTid(season);
	const built = buildOddsTeams(teamSeasons, playersByTid, teamsByTid);
	return {
		numDaysUntilPlayoffs: getNumDaysUntilPlayoffs(schedule, today),
		remainingGames: getRemainingGames(schedule, built.regularSeasonOvrs, today),
		season,
		teams: built.teams,
	};
};

// Returns undefined if title odds can't be computed
export const getTeamOdds = async () => {
	const season = g.get("season");
	const phase = g.get("phase");

	let playoffSeries;
	if (phase >= PHASE.PLAYOFFS) {
		playoffSeries = await idb.cache.playoffSeries.get(season);
		if (!playoffSeries) {
			return;
		}
	}

	return simTeamOdds({
		...(await loadOddsInputs(season, phase)),
		playoffSeries,
	});
};

// Before the regular season there is no schedule yet, so this generates one like the real one will be
const genPreseasonSchedule = async (teamSeasons: TeamSeason[]) => {
	const { tids } = genSchedule(
		await addLastDivRanks(
			teamSeasons.map(({ cid, did, tid }) => ({
				seasonAttrs: { cid, did },
				tid,
			})),
		),
	);
	return addDaysToSchedule(
		tids.map(([homeTid, awayTid]) => ({ awayTid, homeTid })),
	);
};

// The same schedule updateClinchedPlayoffs uses, so odds agree with what has been clinched.
const getRegularSeasonSchedule = async (inputs: {
	phase: number;
	teamSeasons: TeamSeason[];
}): Promise<ScheduleGame[]> => {
	const { phase } = inputs;
	if (phase === PHASE.PRESEASON) {
		return genPreseasonSchedule(inputs.teamSeasons);
	}

	if (phase === PHASE.REGULAR_SEASON || phase === PHASE.AFTER_TRADE_DEADLINE) {
		return await getSchedule();
	}

	return [];
};
