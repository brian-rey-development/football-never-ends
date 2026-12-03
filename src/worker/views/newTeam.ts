import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import { PHASE } from "../../common/constants.ts";
import { orderBy } from "../../common/utils.ts";
import type { Player } from "../../common/types/player.ts";
import { getHistoryTeam } from "./teamHistory.ts";
import { getPlayoffsByConfBySeason } from "./frivolitiesTeamSeasons.ts";
import { defineView } from "../util/defineView.ts";
import { getStarterOvrs } from "./footballRoster/league.ts";
import { around, scoutedSpread } from "./scoutedSpread.ts";
import { pickDesc } from "../util/pickDesc.ts";
import { formatAll } from "../core/player/format/index.ts";
import { loadUserValueInputs } from "../core/player/userValue.ts";
import { getUserValue } from "../core/player/userValue.ts";
import { getPlayoffsByConf } from "../core/season/getPlayoffsByConf.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";
import teamOvr from "../core/team/ovr.ts";

const getTeamRating = async (tid: number) => {
	const playersAll = await idb.cache.players.indexGetAll("playersByTid", tid);
	const players = await formatAll(playersAll, {
		attrs: ["injury"],
		ratings: ["ovr", "ovrs", "pos", ...(["ovrRange"] as const)],
		season: g.get("season"),
		fuzz: true,
	});
	const ovr = teamOvr(players);
	return { ovr, ovrRange: around(ovr, scoutedSpread(players)) };
};

export const getTeamOvr = async (tid: number) => (await getTeamRating(tid)).ovr;

const NUM_TOP_PLAYERS = 5;

// Ordered by what the user's team thinks of them, since ordering by the real value would reveal who is really good
// Football shows scouted ability as a range, so it needs the scouts' interval too
const scoutedRanges = ["ovrRange", "potRange"] as const;

export const getTopPlayers = async (playersRaw: Player[]) => {
	await loadUserValueInputs();
	const userValues = new Map(playersRaw.map((p) => [p.pid, getUserValue(p)]));
	const players = await formatAll(playersRaw, {
		attrs: ["pid", "firstName", "lastName", "age", "watch"],
		ratings: ["ovr", "pot", "pos", "skills", ...scoutedRanges],
		season: g.get("season"),
		fuzz: true,
	});
	return orderBy(players, (p) => userValues.get(p.pid)!, "desc").slice(
		0,
		NUM_TOP_PLAYERS,
	);
};

const addHistoryAndPicksAndPlayers = async <T extends { tid: number }>(
	teams: T[],
) => {
	const teamsAugmented = [];

	const playoffsByConfBySeason = await getPlayoffsByConfBySeason();
	for (const t of teams) {
		const teamSeasons = await idb.merged.teamSeasons.getAll({ tid: t.tid });

		const historyTotal = getHistoryTeam(teamSeasons, playoffsByConfBySeason);
		const historyUser = getHistoryTeam(
			teamSeasons.filter(
				(teamSeason) => g.get("userTid", teamSeason.season) === teamSeason.tid,
			),
			playoffsByConfBySeason,
		);

		const draftPicksRaw = await idb.merged.draftPicks.getAll({ tid: t.tid });

		const draftPicks = await Promise.all(
			draftPicksRaw.map(async (dp) => {
				return {
					...dp,
					desc: await pickDesc(dp),
				};
			}),
		);

		const players = await getTopPlayers(
			await idb.cache.players.indexGetAll("playersByTid", t.tid),
		);

		teamsAugmented.push({
			...t,
			total: {
				won: historyTotal.totalWon,
				lost: historyTotal.totalLost,
				tied: historyTotal.totalTied,
				otl: historyTotal.totalOtl,
				winp: historyTotal.totalWinp,
				finalsAppearances: historyTotal.finalsAppearances,
				championships: historyTotal.championships,
				lastChampionship: historyTotal.lastChampionship,
			},
			user: {
				won: historyUser.totalWon,
				lost: historyUser.totalLost,
				tied: historyUser.totalTied,
				otl: historyUser.totalOtl,
				winp: historyUser.totalWinp,
				finalsAppearances: historyUser.finalsAppearances,
				championships: historyUser.championships,
				lastChampionship: historyUser.lastChampionship,
			},
			draftPicks,
			players,
		});
	}

	return teamsAugmented;
};

export default defineView({
	id: "newTeam",
	load: async ({ updateEvents }) => {
		// When switching teams, the "leagues" update event is sent out, so we want to ignore that because otherwise the UI flickers before redirecting
		if (!updateEvents.has("leagues")) {
			const rawTeams = await getFormattedAll({
				attrs: [
					"tid",
					"region",
					"name",
					"pop",
					"imgURL",
					"imgURLSmall",
					"cid",
					"abbrev",
				],
				seasonAttrs: [
					"winp",
					"won",
					"lost",
					"tied",
					"otl",
					"season",
					"playoffRoundsWon",
					"revenue",
				],
				season: g.get("season"),
				active: true,
				addDummySeason: true,
			});

			const teamsAll = helpers.addPopRank(rawTeams);

			const numActiveTeams = teamsAll.length;

			const expansionDraft = g.get("expansionDraft");
			const expansion =
				g.get("phase") === PHASE.EXPANSION_DRAFT &&
				expansionDraft.phase === "protection" &&
				expansionDraft.allowSwitchTeam;
			const expansionTids =
				expansionDraft.phase === "protection"
					? expansionDraft.expansionTids
					: []; // TypeScript bullshit
			const otherTeamsWantToHire = g.get("otherTeamsWantToHire");

			const t = await idb.cache.teams.get(g.get("userTid"));
			const disabled = t ? t.disabled : false;

			// Remove user's team (no re-hiring immediately after firing)
			let teams = teamsAll.filter((t) => t.tid !== g.get("userTid"));

			if (expansion) {
				// User team will always be first, cause expansion teams are at the end of the teams list
				teams = teams.filter((t) => expansionTids.includes(t.tid));
			} else if (otherTeamsWantToHire) {
				// Deterministic random selection of teams
				teams = orderBy(teams, (t) => t.seasonAttrs.revenue % 10, "asc").slice(
					0,
					5,
				);
			} else if (!g.get("godMode")) {
				// If not in god mode, user must have been fired or team folded

				// Only get option of 5 worst
				teams = orderBy(teams, (t) => t.seasonAttrs.winp, "asc").slice(0, 5);
			}

			let orderedTeams = orderBy(teams, ["region", "name", "tid"]);
			if ((expansion && !g.get("gameOver")) || otherTeamsWantToHire) {
				// User team first!
				const userTeam = teamsAll.find((t) => t.tid === g.get("userTid"));
				if (userTeam) {
					orderedTeams = [
						userTeam,
						...orderedTeams.filter((t) => t !== userTeam),
					];
				}
			}

			const numPlayoffRounds = g.get("numGamesPlayoffSeries", "current").length;

			const playoffsByConf = await getPlayoffsByConf(g.get("season"));

			const teamsWithOvr = orderedTeams.map((t) => ({
				...t,
				ovr: 0,
				ovrRange: undefined as readonly [number, number] | undefined,
				roundsWonText: helpers.roundsWonText({
					playoffRoundsWon: t.seasonAttrs.playoffRoundsWon,
					numPlayoffRounds,
					playoffsByConf,
				}),
			}));
			for (const t of teamsWithOvr) {
				const rating = await getTeamRating(t.tid);
				t.ovr = rating.ovr;
				t.ovrRange = rating.ovrRange;
			}

			const finalTeams = await addHistoryAndPicksAndPlayers(teamsWithOvr);

			return {
				confs: g.get("confs"),
				disabled,
				expansion,
				numActiveTeams,
				otherTeamsWantToHire,
				teams: finalTeams,
				starterOvrs: await getStarterOvrs(),
			};
		}
	},
});
