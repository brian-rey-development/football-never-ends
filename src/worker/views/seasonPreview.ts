import type { PlayerInjury } from "@fne/football";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import { defineView } from "../util/defineView.ts";
import { orderBy } from "../../common/utils.ts";
import { PHASE } from "../../common/constants.ts";
import { loadAbbrevs } from "./gameLog.ts";
import { getPlayoffsByConf } from "../core/season/getPlayoffsByConf.ts";
import { validateSeasonOnly } from "../util/processInputs.ts";
import {
	scoutedTeamRating,
	type ScoutedEntry,
} from "../core/team/scoutedRating.ts";
import type { Player } from "../../common/types/player.ts";
import { getStarterOvrs } from "./footballRoster/league.ts";
import { formatAll } from "../core/player/format/index.ts";
import ovr from "../core/team/ovr.ts";

// Football shows scouted ability as a range, so it needs the scouts' interval too
const scoutedRanges = ["ovrRange", "potRange"] as const;

type RatedPlayer = {
	injury: PlayerInjury;
	ratings: ScoutedEntry["ratings"];
};

const scoutedRatingOf = (players: readonly RatedPlayer[]) =>
	scoutedTeamRating(players);

const tidAtSeasonEnd = (p: Player, season: number) =>
	p.stats.findLast((row) => row.season === season)?.tid;

// Football never sends a team's true rating, so the scouts' read of last season's rosters stands in for the stored ovrEnd
const scoutedTeamOvrs = async (season: number) => {
	const raw = await idb.merged.players.getAll({ activeSeason: season });
	const tids = new Map(raw.map((p) => [p.pid, tidAtSeasonEnd(p, season)]));
	const players: (RatedPlayer & { pid: number })[] = await formatAll(raw, {
		attrs: ["pid", "injury"],
		ratings: ["ovr", "ovrs", "pos", "ovrRange"],
		season,
		fuzz: true,
	});
	const byTid = Map.groupBy(players, (p) => tids.get(p.pid));
	byTid.delete(undefined);
	return new Map(
		[...byTid].map(([tid, roster]) => [tid, scoutedTeamRating(roster).est]),
	);
};

export default defineView({
	id: "seasonPreview",
	processInputs: validateSeasonOnly,
	load: async ({ inputs: { season }, updateEvents, prevInputs }) => {
		if (updateEvents.has("firstRun") || prevInputs?.season !== season) {
			const NUM_PLAYERS_TO_SHOW = 10;
			const NUM_TEAMS_TO_SHOW = 5;

			const playersRaw = await idb.merged.players.getAll({
				activeSeason: season,
			});

			const prevTeamTidsByPid = new Map<number, number>();

			for (const p of playersRaw) {
				const prevTid = p.stats.findLast(
					(row) => row.season === season - 1,
				)?.tid;
				if (prevTid === undefined) {
					continue;
				}

				let currentTid;
				if (
					g.get("season") === season &&
					(g.get("phase") === PHASE.PRESEASON ||
						!p.stats.some((row) => row.season === season))
				) {
					currentTid = p.tid;
				} else {
					currentTid = p.stats.find((row) => row.season === season)?.tid;
				}

				if (currentTid === undefined || currentTid < 0) {
					continue;
				}

				if (currentTid !== prevTid) {
					prevTeamTidsByPid.set(p.pid, prevTid);
				}
			}

			const players = await formatAll(playersRaw, {
				attrs: [
					"pid",
					"tid",
					"abbrev",
					"firstName",
					"lastName",
					"age",
					"watch",
					"draft",
					"injury",
				],
				ratings: [
					"ovr",
					"pot",
					"dovr",
					"dpot",
					"pos",
					"skills",
					"ovrs",
					...scoutedRanges,
				],
				season,
				fuzz: true,
			});

			const playersTopAll = orderBy(players, (p) => p.ratings.ovr, "desc");

			const playersTop = playersTopAll.slice(0, NUM_PLAYERS_TO_SHOW);
			const playersImproving = orderBy(
				players.filter((p) => p.ratings.dovr > 0),
				(p) => p.ratings.ovr + 2 * p.ratings.dovr,
				"desc",
			).slice(0, NUM_PLAYERS_TO_SHOW);
			const playersDeclining = orderBy(
				players.filter((p) => p.ratings.dovr < 0),
				(p) => p.ratings.ovr - 3 * p.ratings.dovr,
				"desc",
			).slice(0, NUM_PLAYERS_TO_SHOW);
			const playersTopRookies = orderBy(
				players.filter((p) => p.draft.year === season - 1),
				(p) => p.ratings.ovr,
				"desc",
			).slice(0, NUM_PLAYERS_TO_SHOW);

			const playersNewTeam = [];
			if (prevTeamTidsByPid.size > 0) {
				const prevAbbrevs = await loadAbbrevs(season - 1);
				for (const p of playersTopAll) {
					const prevTid = prevTeamTidsByPid.get(p.pid);
					if (prevTid !== undefined) {
						playersNewTeam.push({
							...p,
							prevTid,
							prevAbbrev: prevAbbrevs[prevTid] ?? helpers.getAbbrev(prevTid),
						});
						if (playersNewTeam.length === NUM_PLAYERS_TO_SHOW) {
							break;
						}
					}
				}
			}

			const teamSeasonsCurrent = await idb.merged.teamSeasons.getAll({
				season,
			});
			const teamSeasonsPrev = await idb.merged.teamSeasons.getAll({
				season: season - 1,
			});

			const playersByTid = Map.groupBy(players, (t) => t.tid);
			const prevScouted = await scoutedTeamOvrs(season - 1);

			// These are used when displaying last year's playoff results, so they are for last season
			const numPlayoffRounds = g.get(
				"numGamesPlayoffSeries",
				season - 1,
			).length;
			const playoffsByConf = await getPlayoffsByConf(season - 1);

			const teamSeasons = teamSeasonsCurrent.map((teamSeason) => {
				const teamPlayers = playersByTid.get(teamSeason.tid) ?? [];

				const scouted = scoutedRatingOf(teamPlayers);

				// Hasn't played first game yet, or old season where ovrStart didn't exist
				const ovrStart =
					scouted?.est ?? teamSeason.ovrStart ?? ovr(teamPlayers);

				const teamSeasonPrev = teamSeasonsPrev.find(
					(ts) => ts.tid === teamSeason.tid,
				);
				const ovrPrev =
					(scouted
						? prevScouted.get(teamSeason.tid)
						: teamSeasonPrev?.ovrEnd) ?? ovrStart;
				const dovr = ovrStart - ovrPrev;

				const teamInfoCache = g.get("teamInfoCache")[teamSeason.tid]!;

				const lastSeason = teamSeasonPrev
					? {
							won: teamSeasonPrev.won,
							lost: teamSeasonPrev.lost,
							tied: teamSeasonPrev.tied,
							otl: teamSeasonPrev.otl,
							roundsWonText: helpers.roundsWonText({
								playoffRoundsWon: teamSeasonPrev.playoffRoundsWon,
								numPlayoffRounds,
								playoffsByConf,
							}),
						}
					: undefined;

				return {
					tid: teamSeason.tid,
					abbrev: teamSeason.abbrev ?? teamInfoCache.abbrev,
					region: teamSeason.region ?? teamInfoCache.region,
					name: teamSeason.name ?? teamInfoCache.name,
					ovr: ovrStart,
					ovrRange: scouted ? ([scouted.lo, scouted.hi] as const) : undefined,
					dovr,
					players: orderBy(teamPlayers, (p) => p.ratings.ovr, "desc").slice(
						0,
						2,
					),
					lastSeason,
				};
			});

			const teamsTop = orderBy(teamSeasons, "ovr", "desc").slice(
				0,
				NUM_TEAMS_TO_SHOW,
			);
			const teamsImproving = orderBy(
				teamSeasons.filter((t) => t.dovr > 0),
				"dovr",
				"desc",
			).slice(0, NUM_TEAMS_TO_SHOW);
			const teamsDeclining = orderBy(
				teamSeasons.filter((t) => t.dovr < 0),
				"dovr",
				"asc",
			).slice(0, NUM_TEAMS_TO_SHOW);

			return {
				playersDeclining,
				playersImproving,
				playersNewTeam,
				playersTop,
				playersTopRookies,
				season,
				teamsDeclining,
				teamsImproving,
				teamsTop,
				starterOvrs: await getStarterOvrs(),
			};
		}
	},
});
