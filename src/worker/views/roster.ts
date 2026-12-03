import { PHASE } from "../../common/constants.ts";
import { POSITIONS, positionIndex } from "@fne/football";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import type { TeamSeasonAttr } from "../../common/types/team.ts";
import { defineView } from "../util/defineView.ts";
import { addMood } from "./freeAgents.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { getActualPlayThroughInjuries } from "../core/game/playThroughInjuries.ts";
import {
	ORDER_TEAMS_SEASON_ATTRS,
	ORDER_TEAMS_STATS,
	orderTeams,
} from "../util/orderTeams.ts";
import type { RouteParams } from "@fne/contract";
import { validateTeam } from "../util/processInputs.ts";
import { validateSeason } from "../util/processInputs.ts";
import { validateSeasonType } from "../util/processInputs.ts";
import { getFootballRoster } from "./footballRoster/index.ts";
import { formatAll } from "../core/player/format/index.ts";
import { getPlayoffsByConf } from "../core/season/getPlayoffsByConf.ts";
import avgAge from "../core/team/avgAge.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";
import { getFormatted } from "../core/team/getFormatted.ts";
import ovr from "../core/team/ovr.ts";

const processInputs = (params: RouteParams<"roster">) => {
	// Fix broken links
	if (params.team === "FA" || params.team === "FA_-1") {
		// https://stackoverflow.com/a/59923262/786644
		const returnValue = {
			redirectUrl: helpers.leagueUrl(["free_agents"]),
		};
		return returnValue;
	}

	const season = validateSeason(params.season);

	if (params.team === "DP" || params.team === "DP_-2") {
		let redirectUrl;
		const draftAlreadyHappened =
			season < g.get("season") ||
			(season === g.get("season") && g.get("phase") > PHASE.DRAFT);
		if (draftAlreadyHappened) {
			redirectUrl = helpers.leagueUrl(["draft_history", season]);
		} else {
			redirectUrl = helpers.leagueUrl(["draft_scouting"]);
		}

		// https://stackoverflow.com/a/59923262/786644
		const returnValue = {
			redirectUrl,
		};
		return returnValue;
	}

	const tid = validateTeam(params.team);
	return { playoffs: validateSeasonType(params.playoffs), season, tid };
};

const sortByPos = (p: {
	ratings: {
		ovr: number;
		pos: string;
	};
}) => {
	const ind = positionIndex(p.ratings.pos);
	return (POSITIONS.length - ind) * 1000 + p.ratings.ovr;
};

const getStandingsInfo = async (info: { season: number; tid: number }) => {
	const teams = await getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ORDER_TEAMS_SEASON_ATTRS,
		stats: ORDER_TEAMS_STATS,
		season: info.season,
		showNoStats: true,
	});

	const cid = teams.find((t) => t.tid === info.tid)?.seasonAttrs.cid;

	const playoffsByConf = await getPlayoffsByConf(info.season);

	const confOrAllTeams = await orderTeams(
		teams.filter((t) => !playoffsByConf || t.seasonAttrs.cid === cid),
		teams,
	);

	const usePts = g.get("pointsFormula", info.season) !== "";

	const firstPlaceTeam = confOrAllTeams[0];

	if (firstPlaceTeam) {
		let rank = 1;
		for (const t of confOrAllTeams) {
			if (!playoffsByConf || t.seasonAttrs.cid === cid) {
				if (t.tid === info.tid) {
					let gbOtherTeam;
					if (t.tid === firstPlaceTeam.tid) {
						// This team is in first place, so actually show how far ahead they are
						gbOtherTeam = confOrAllTeams[1];
					} else {
						// Games back from first place
						gbOtherTeam = firstPlaceTeam;
					}
					let gb;
					if (gbOtherTeam) {
						gb = usePts
							? gbOtherTeam.seasonAttrs.pts - t.seasonAttrs.pts
							: helpers.gb(gbOtherTeam.seasonAttrs, t.seasonAttrs);
					} else {
						gb = 0;
					}

					return { gb, playoffsByConf, rank };
				}

				rank += 1;
			}
		}
	}

	return { gb: 0, playoffsByConf, rank: undefined };
};

export default defineView({
	id: "roster",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("gameAttributes") ||
			updateEvents.has("playerMovement") ||
			updateEvents.has("team") ||
			(inputs.season === g.get("season") &&
				(updateEvents.has("gameSim") || updateEvents.has("newPhase"))) ||
			(updateEvents.has("newPhase") && g.get("phase") === PHASE.PRESEASON) ||
			inputs.tid !== prevInputs?.tid ||
			inputs.playoffs !== prevInputs?.playoffs ||
			inputs.season !== prevInputs?.season
		) {
			const stats = ["gp", "keyStats", "av"] as const;

			const seasonAttrs: TeamSeasonAttr[] = [
				"profit",
				"won",
				"lost",
				"tied",
				"otl",
				"playoffRoundsWon",
				"imgURL",
				"region",
				"name",
				"avgAge",
				"note",
			];
			const t = await getFormatted({
				season: inputs.season,
				tid: inputs.tid,
				attrs: [
					"tid",
					"strategy",
					"region",
					"name",
					"keepRosterSorted",
					"playThroughInjuries",
				],
				seasonAttrs,
				stats: ["pts", "oppPts", "gp"],
				addDummySeason: true,
			});

			if (!t) {
				const returnValue = {
					errorMessage: "Invalid team ID.",
				};
				return returnValue;
			}

			const attrs = [
				"pid",
				"name",
				"tid",
				"draft",
				"firstName",
				"lastName",
				"age",
				"born",
				"contract",
				"rosterOrder",
				"injury",
				"ptModifier",
				"watch",
				"untradable",
				"hof",
				"latestTransaction",
				"awards",
			] as const;

			const ratings = [
				"ovr",
				"pot",
				"ovrRange",
				"potRange",
				"dovr",
				"dpot",
				"skills",
				"pos",
				"ovrs",
			] as const;
			const stats2 = [
				...stats,
				"yearsWithTeam",
				"jerseyNumber",
				"min",
				"gp",
			] as const;

			let players;
			if (inputs.season === g.get("season")) {
				// Show players currently on the roster
				const playersAll = await idb.cache.players.indexGetAll(
					"playersByTid",
					inputs.tid,
				);

				const playersWithMood = await addMood(
					await formatAll(playersAll, {
						attrs,
						ratings,
						seasonType: inputs.playoffs,
						stats: stats2,
						season: inputs.season,
						tid: inputs.tid,
						showNoStats: true,
						showRookies: true,
						fuzz: true,
					}),
					playersAll,
				);

				playersWithMood.sort((a, b) => sortByPos(b) - sortByPos(a));

				players = playersWithMood;
			} else {
				// Show all players with stats for the given team and year
				const playersAll = await idb.merged.players.getAll({
					activeSeason: inputs.season,
					statsTid: inputs.tid,
				});
				const playersFormatted = await formatAll(playersAll, {
					attrs,
					ratings,
					seasonType: inputs.playoffs,
					stats: stats2,
					season: inputs.season,
					tid: inputs.tid,
					fuzz: true,
				});

				playersFormatted.sort((a, b) => sortByPos(b) - sortByPos(a));

				players = playersFormatted.map((p) => ({
					...p,
					mood: undefined,
				}));
			}

			const playoffsOvr =
				(g.get("phase") === PHASE.PLAYOFFS &&
					g.get("season") === inputs.season) ||
				inputs.playoffs === "playoffs";

			const { gb, playoffsByConf, rank } = await getStandingsInfo(inputs);

			const t2 = {
				...t,
				ovr: ovr(players, {
					playoffs: playoffsOvr,
				}),
				ovrCurrent: ovr(players, {
					accountForInjuredPlayers: {
						numDaysInFuture: 0,
						playThroughInjuries: getActualPlayThroughInjuries(t),
					},
					playoffs: playoffsOvr,
				}),
				roundsWonText: helpers.roundsWonText({
					playoffRoundsWon: t.seasonAttrs.playoffRoundsWon,
					numPlayoffRounds: g.get("numGamesPlayoffSeries", inputs.season)
						.length,
					playoffsByConf: await getPlayoffsByConf(inputs.season),
				}),
				gb,
				rank,
			};
			t2.seasonAttrs.avgAge = t2.seasonAttrs.avgAge ?? avgAge(players);

			const playersWithSeasonAwards = players.map((p) => ({
				...p,
				awards: p.awards.filter((award) => award.season === inputs.season),
			}));

			const footballRoster =
				inputs.season === g.get("season")
					? await getFootballRoster(inputs.tid, t.playThroughInjuries)
					: undefined;

			return {
				footballRoster,
				playoffs: inputs.playoffs,
				playoffsByConf,
				players: addFirstNameShort(playersWithSeasonAwards),
				season: inputs.season,
				stats,
				t: t2,
				tid: inputs.tid,
			};
		}
	},
});
