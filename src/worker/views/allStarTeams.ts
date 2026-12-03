import { type PlayerInjury, POSITIONS, positionIndex } from "@fne/football";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import type { AllStars, AllStarPlayer } from "../../common/types/allStar.ts";
import { defineView } from "../util/defineView.ts";
import { PHASE } from "../../common/constants.ts";
import { orderBy } from "../../common/utils.ts";
import { getTeamInfoBySeason } from "../util/getTeamInfoBySeason.ts";
import { validateSeasonOnly } from "../util/processInputs.ts";
import { extraStats } from "../util/processPlayersHallOfFame.ts";
import getOrCreate from "../core/allStar/getOrCreate.ts";
import allStarNextGameIsAllStar from "../core/allStar/nextGameIsAllStar.ts";
import { format } from "../core/player/format/index.ts";

// Football shows scouted ability as a range, so it needs the scouts' interval too
const scoutedRanges = ["ovrRange"] as const;

const sortByPos = (p: {
	bestPos: string;
	ratings: {
		ovr: number;
	};
}) => {
	const ind = positionIndex(p.bestPos);
	return (POSITIONS.length - ind) * 1000 + p.ratings.ovr;
};

const stats = ["keyStats"] as const;

const getPlayerInfo = async (
	{ pid, tid, name }: AllStarPlayer,
	season: number,
) => {
	const p = await idb.merged.players.get(pid);
	if (!p) {
		// Can happen if player was deleted before starting sim
		return;
	}

	const p2 = await format(p, {
		attrs: ["pid", "injury", "watch", "age", "numAllStar"],
		ratings: ["ovr", "skills", "pos", ...scoutedRanges],
		season,
		stats: [...stats, "jerseyNumber", ...extraStats],
		fuzz: true,
		showNoStats: true,
		mergeStats: "totOnly",
	});

	if (!p2) {
		return;
	}

	return {
		...p2,

		// Use values at time of draft
		tid,
		name,
		abbrev:
			(await getTeamInfoBySeason(tid, season))?.abbrev ??
			helpers.getAbbrev(p.tid),

		bestPos: p2.ratings.pos,
	};
};

const augment = async (allStars: AllStars) => {
	const remaining = (
		await Promise.all(
			allStars.remaining.map((info) => getPlayerInfo(info, allStars.season)),
		)
	).filter((p) => p !== undefined);
	const loadTeam = async (infos: AllStars["teams"][number]) =>
		(
			await Promise.all(
				infos.map((info) => getPlayerInfo(info, allStars.season)),
			)
		).filter((p) => p !== undefined);
	const teams: [
		Awaited<ReturnType<typeof loadTeam>>,
		Awaited<ReturnType<typeof loadTeam>>,
	] = [await loadTeam(allStars.teams[0]), await loadTeam(allStars.teams[1])];

	for (const t of teams) {
		t.sort((a, b) => sortByPos(b) - sortByPos(a));
	}
	remaining.sort((a, b) => sortByPos(b) - sortByPos(a));

	return {
		finalized: allStars.finalized,
		gid: allStars.gid,
		remaining,
		teams,
		teamNames: allStars.teamNames,
	};
};

export default defineView({
	id: "allStarTeams",
	processInputs: validateSeasonOnly,
	load: async ({ inputs: { season }, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("gameSim") ||
			updateEvents.has("playerMovement") ||
			updateEvents.has("gameAttributes") ||
			season !== prevInputs?.season
		) {
			const allStars = await getOrCreate(season);
			if (allStars === undefined) {
				if (season === g.get("season") && g.get("phase") < PHASE.PLAYOFFS) {
					return {
						redirectUrl: helpers.leagueUrl(["all_star", "teams", season - 1]),
					};
				}

				// https://stackoverflow.com/a/59923262/786644
				const returnValue = {
					errorMessage: "All-Star teams not found",
				};
				return returnValue;
			}

			const { finalized, gid, teams, teamNames, remaining } =
				await augment(allStars);

			const nextGameIsAllStar =
				season === g.get("season") && (await allStarNextGameIsAllStar());

			const godMode = g.get("godMode");

			let allPossiblePlayers: {
				pid: number;
				tid: number;
				name: string;
				abbrev: string;
				injury: PlayerInjury;
			}[] = [];
			if (godMode) {
				allPossiblePlayers = orderBy(
					await idb.cache.players.indexGetAll("playersByTid", [0, Infinity]),
					["lastName", "firstName"],
				).map((p) => ({
					pid: p.pid,
					tid: p.tid,
					name: `${p.firstName} ${p.lastName}`,
					abbrev: helpers.getAbbrev(p.tid),
					injury: p.injury,
				}));
			}

			return {
				allPossiblePlayers,
				finalized,
				gid,
				nextGameIsAllStar,
				remaining,
				season,
				stats,
				teams,
				teamNames,
			};
		}
	},
});
