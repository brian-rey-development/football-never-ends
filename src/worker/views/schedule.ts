import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import type { Game } from "../../common/types/game.ts";
import { groupByUnique, orderBy } from "../../common/utils.ts";
import { last } from "@fne/kernel";
import { getActualPlayThroughInjuries } from "../core/game/playThroughInjuries.ts";
import { getProcessedGames } from "../util/getProcessedGames.ts";
import { defineView, keepType, type ViewArgs } from "../util/defineView.ts";
import type { RouteParams } from "@fne/contract";
import { validateTeam } from "../util/processInputs.ts";
import {
	isAllStarGame,
	isTradeDeadline,
	teamFormOf,
	type TeamForm,
} from "@fne/football";
import { formatAll } from "../core/player/format/index.ts";
import { loadUserScoutingLevel } from "../core/scouting/estimate/levels.ts";
import { getUserOvrPot } from "../core/scouting/estimate/levels.ts";
import getSchedule from "../core/season/getSchedule.ts";
import hasTies from "../core/season/hasTies.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";
import teamOvr from "../core/team/ovr.ts";

const processInputs = (params: RouteParams<"schedule">) => {
	const tid = validateTeam(params.team);
	return { tid };
};

export const getUpcoming = async ({
	cid,
	day,
	onlyOneGame,
	tid,
}: {
	cid?: number;
	day?: number;
	onlyOneGame?: boolean;
	tid?: number;
}) => {
	const schedule = await getSchedule();

	const firstGame = schedule[0];
	if (!firstGame) {
		return [];
	}

	// Use this to calculate injury healing from today until the day of a game
	const todayDay = firstGame.day;

	let cidFilter:
		| ((game: { awayTid: number; homeTid: number }) => boolean)
		| undefined;
	if (cid !== undefined) {
		const tids = new Set(
			(await idb.cache.teams.getAll())
				.filter((t) => t.cid === cid)
				.map((t) => t.tid),
		);

		cidFilter = ({ awayTid, homeTid }) => {
			return (
				isAllStarGame(homeTid, awayTid) ||
				isTradeDeadline(homeTid, awayTid) ||
				tids.has(awayTid) ||
				tids.has(homeTid)
			);
		};
	}

	let keptOneGame = false;
	const filteredSchedule = schedule.filter((game) => {
		const keep =
			(tid === undefined ||
				tid === game.homeTid ||
				tid === game.awayTid ||
				isAllStarGame(game.homeTid, game.awayTid) ||
				isTradeDeadline(game.homeTid, game.awayTid)) &&
			(day === undefined || game.day === day) &&
			(!onlyOneGame || !keptOneGame) &&
			(!cidFilter || cidFilter(game));

		if (keep) {
			keptOneGame = true;
		}

		return keep;
	});

	if (filteredSchedule.length === 0) {
		return [];
	}

	const teams = await getFormattedAll({
		attrs: ["playThroughInjuries", "tid"],
		seasonAttrs: ["won", "lost", "tied", "otl"],
		season: g.get("season"),
		active: true,
	});
	const teamsByTid = groupByUnique(teams, "tid");

	// Only load players on teams that are actually needed, since often this is just for one game (such as updating the user's next game after every day of the regular season). Active players have tid >= 0
	const tidsNeeded = new Set<number>();
	for (const game of filteredSchedule) {
		if (game.homeTid >= 0) {
			tidsNeeded.add(game.homeTid);
		}
		if (game.awayTid >= 0) {
			tidsNeeded.add(game.awayTid);
		}
	}
	const playersRaw = [];
	for (const tid of tidsNeeded) {
		playersRaw.push(
			...(await idb.cache.players.indexGetAll("playersByTid", tid)),
		);
	}
	const players = await formatAll(playersRaw, {
		attrs: ["injury", "tid"],
		ratings: ["ovr", "pos", "ovrs"],
		season: g.get("season"),
		fuzz: true,
	});
	const playersByTid = Map.groupBy(players, (t) => t.tid);

	const playoffSeries = await idb.cache.playoffSeries.get(g.get("season"));
	const roundSeries = playoffSeries
		? playoffSeries.currentRound === -1 && playoffSeries.playIns
			? playoffSeries.playIns.flat()
			: playoffSeries.series[playoffSeries.currentRound]
		: undefined;

	const getTeam = (tid: number, day: number) => {
		// All-Star Game or trade deadline
		if (tid < 0) {
			return { tid };
		}

		const t = teamsByTid[tid];

		// For basketball this is fast, but for other sports it's a bit slow. Could cache sometimes, depending on which players are injured (if nobody is in playThroughInjuries window). This would apply by default in the regular season, which is what matters, since the default is 0
		const ovr = teamOvr(playersByTid.get(tid) ?? [], {
			accountForInjuredPlayers: {
				numDaysInFuture: day - todayDay,
				playThroughInjuries: getActualPlayThroughInjuries(t ?? "default"),
			},

			// This is better than checking g.get("phase"), because g.get("phase") will still show up as regular season when this is called (via setSchedule) from newDayPlayoffSeries
			playoffs: !!roundSeries,
		});

		if (!t) {
			throw new Error(`No team found for tid ${tid}`);
		}

		let playoffs:
			| {
					seed: number;
					won: number;
					lost: number;
			  }
			| undefined;
		if (roundSeries) {
			for (const series of roundSeries) {
				if (series.home.tid === tid) {
					playoffs = {
						seed: series.home.seed,
						won: series.home.won,
						lost: series.away ? series.away.won : 0,
					};
				} else if (series.away?.tid === tid) {
					playoffs = {
						seed: series.away.seed,
						won: series.away.won,
						lost: series.home.won,
					};
				}
			}
		}

		return {
			ovr,
			tid,
			won: t.seasonAttrs.won,
			lost: t.seasonAttrs.lost,
			tied: t.seasonAttrs.tied,
			otl: t.seasonAttrs.otl,
			playoffs,
		};
	};

	const upcoming: {
		finals?: boolean;
		forceWin?: number | "tie";
		gid: number;
		season: number;
		teams: [ReturnType<typeof getTeam>, ReturnType<typeof getTeam>];
	}[] = filteredSchedule.map(
		({ awayTid, day, finals, forceWin, gid, homeTid }) => {
			return {
				finals,
				forceWin,
				gid,
				season: g.get("season"),
				teams: [getTeam(homeTid, day), getTeam(awayTid, day)],
			};
		},
	);

	return upcoming;
};

export const getTopPlayers = async (
	skipTid: number | undefined,
	numPerTeam: number,

	// On daily schedule, for baseball SP calculation, we don't need to look at any games beyond the requested day
	targetDay?: number,
) => {
	const formatOptions = (tid: number) => {
		return {
			attrs: ["pid", "name", "injury", "abbrev", "tid"],
			ratings: ["ovr", "pos"],
			season: g.get("season"),
			stats: undefined,
			showNoStats: true,
			showRookies: true,
			tid,
			fuzz: true,
		} as const;
	};

	const topPlayers: Record<
		number,
		Awaited<ReturnType<typeof formatAll<ReturnType<typeof formatOptions>>>>
	> = {};

	const teamInfoCache = g.get("teamInfoCache");
	await loadUserScoutingLevel();

	for (const [tid, t] of teamInfoCache.entries()) {
		if (t.disabled || tid === skipTid) {
			continue;
		}

		const playersRaw = orderBy(
			await idb.cache.players.indexGetAll("playersByTid", tid),
			(p) => {
				const ratings = last(p.ratings);
				return getUserOvrPot(p, ratings).ovr;
			},
			"desc",
		)
			.slice(0, numPerTeam)
			.reverse();

		const players = await formatAll(playersRaw, formatOptions(tid));

		topPlayers[tid] = players;
	}

	return {
		type: "byTid" as const,
		playersByTid: topPlayers,
	};
};

const regularSeasonStats = () =>
	idb.cache.teamStats.indexGetAll("teamStatsByPlayoffsTid", [
		[false],
		[false, "Z"],
	]);

// Scoring and recent results of every team, so any upcoming game can set its two sides against each other
const getTeamForms = async (): Promise<Record<number, TeamForm>> => {
	const season = g.get("season");
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[season], [season, "Z"]],
	);
	const statsByTid = groupByUnique(await regularSeasonStats(), "tid");
	return Object.fromEntries(
		teamSeasons.map((teamSeason) => {
			const stats = statsByTid[teamSeason.tid];
			return [
				teamSeason.tid,
				teamFormOf({
					gp: stats?.gp ?? 0,
					pts: stats?.pts ?? 0,
					oppPts: stats?.oppPts ?? 0,
					lastTen: teamSeason.lastTen,
				}),
			];
		}),
	);
};

// What the next games need on any page that shows them: the games, whether the first one can be watched live, and each side's key players
export const getUpcomingInfo = async (tid: number) => {
	const upcoming = await getUpcoming({ tid });

	let canLiveSimFirstGame = false;
	const upcoming0 = upcoming[0];
	if (upcoming0) {
		const scheduleToday = await getSchedule(true);
		canLiveSimFirstGame = scheduleToday.some(
			(game) => game.gid === upcoming0.gid,
		);
	}

	const topPlayers = await getTopPlayers(tid, 2);

	return {
		canLiveSimFirstGame,
		tid,
		ties: hasTies("current"),
		teamForms: await getTeamForms(),
		topPlayers,
		upcoming,
	};
};

const updateUpcoming = async ({
	inputs,
	updateEvents,
	prevInputs,
}: ViewArgs<typeof processInputs>) => {
	if (
		updateEvents.has("firstRun") ||
		updateEvents.has("gameAttributes") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("newPhase") ||
		inputs.tid !== prevInputs?.tid
	) {
		return await getUpcomingInfo(inputs.tid);
	}
};

const keepPrevOutput = {
	completed: keepType<Game[]>(),
};

// Based on views.gameLog.updateGamesList
const updateCompleted = async ({
	inputs,
	updateEvents,
	prevInputs,
	prevOutput,
}: ViewArgs<typeof processInputs, typeof keepPrevOutput>) => {
	if (updateEvents.has("firstRun") || inputs.tid !== prevInputs?.tid) {
		// Load all games in list
		const completed = await getProcessedGames({
			tid: inputs.tid,
			season: g.get("season"),
			includeAllStarGame: true,
		});

		return {
			completed,
		};
	}

	if (updateEvents.has("gameSim")) {
		// Partial update of only new games
		const completed = prevOutput.completed ?? [];

		const games = await getProcessedGames({
			tid: inputs.tid,
			season: g.get("season"),
			loadedGames: prevOutput.completed,
			includeAllStarGame: true,
		});

		for (let i = games.length - 1; i >= 0; i--) {
			completed.unshift(games[i]!);
		}

		return {
			completed,
		};
	}
};

export default defineView({
	id: "schedule",
	processInputs,
	keepPrevOutput,
	load: async (args) => {
		return Object.assign(
			{},
			await updateUpcoming(args),
			await updateCompleted(args),
		);
	},
});
