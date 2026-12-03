import { idb } from "../../db/idb.ts";
import g from "../g.ts";
import type { Achievement } from "../../../common/types/achievements.ts";
import type { Player } from "../../../common/types/player.ts";
import { getFormatted } from "../../core/team/getFormatted.ts";
import { defaultAwardsFootball } from "../../../common/defaultGameAttributes.ts";
import { findAwardWinners } from "./awardSearch.ts";
import { userWonTitle } from "./userWonTitle.ts";

const checkSleeperPick = async (checkPlayer: (p: Player) => boolean) => {
	const awards = await idb.cache.awards.get(g.get("season"));
	if (!awards) {
		return false;
	}

	const awardKeysToCheck = [
		defaultAwardsFootball.droy,
		defaultAwardsFootball.oroy,
	];

	for (const searchFor of awardKeysToCheck) {
		const winners = findAwardWinners(awards, searchFor);
		for (const winner of winners) {
			if (winner.tid === g.get("userTid")) {
				const p = await idb.cache.players.get(winner.pid);

				if (
					p &&
					p.draft.tid === g.get("userTid") &&
					p.draft.year === g.get("season") - 1 &&
					checkPlayer(p)
				) {
					return true;
				}
			}
		}
	}

	return false;
};

const footballCheckLivingDangerously = async (
	pointDifferentialLimit: number,
) => {
	if (g.get("numGamesPlayoffSeries", "current").length < 3) {
		return false;
	}

	const wonTitle = await userWonTitle();

	if (wonTitle) {
		const games = await idb.cache.games.getAll();
		const userPlayoffGames = games.filter(
			(game) => game.playoffs && game.won.tid === g.get("userTid"),
		);

		return userPlayoffGames.every((game) => {
			const diff = game.won.pts - game.lost.pts;
			return diff <= pointDifferentialLimit;
		});
	}

	return false;
};

export const draftAndPlayoffAchievements: Achievement[] = [
	{
		slug: "sleeper_pick",
		name: "Sleeper Pick",
		desc: "Draft the ROY in the 3rd round or later.",
		category: "Draft",

		check() {
			return checkSleeperPick((p) => {
				return p.draft.round >= 3;
			});
		},

		when: "afterAwards",
	},
	{
		slug: "sleeper_pick_2",
		name: "Sleeper Pick 2",
		desc: "Draft the ROY in the 5th round or later.",
		category: "Draft",

		check() {
			return checkSleeperPick((p) => {
				return p.draft.round >= 5;
			});
		},

		when: "afterAwards",
	},
	{
		slug: "clutch_finish",
		name: "Clutch Finish",
		desc: "Win the championship in OT.",
		category: "Playoffs",

		async check() {
			const games = await idb.cache.games.getAll();
			const game = games.at(-1); // Last game of finals

			return !!game && game.overtimes >= 1 && game.won.tid === g.get("userTid");
		},

		when: "afterPlayoffs",
	},
	{
		slug: "unclutch_finish",
		name: "Unclutch Finish",
		desc: "Lose the championship in OT.",
		category: "Playoffs",

		async check() {
			const games = await idb.cache.games.getAll();
			const game = games.at(-1); // Last game of finals

			return (
				!!game && game.overtimes >= 1 && game.lost.tid === g.get("userTid")
			);
		},

		when: "afterPlayoffs",
	},
	{
		slug: "no_first_round_picks",
		name: "No First Round Picks",
		desc: "Win a title without any players picked in the first round of the draft.",
		category: "Team Composition",

		async check() {
			const wonTitle = await userWonTitle();

			if (!wonTitle) {
				return false;
			}

			const players = await idb.cache.players.indexGetAll(
				"playersByTid",
				g.get("userTid"),
			);

			for (const p of players) {
				if (p.draft.round === 1) {
					return false;
				}
			}

			return true;
		},

		when: "afterPlayoffs",
	},
	{
		slug: "revenge",
		name: "Revenge",
		desc: "Win in the finals against a team you used to control.",
		category: "Playoffs",

		async check() {
			const wonTitle = await userWonTitle();

			if (!wonTitle) {
				return false;
			}

			const playoffSeries = await idb.cache.playoffSeries.get(g.get("season"));

			const matchup = playoffSeries?.series.at(-1)?.[0];

			if (matchup === undefined || matchup.away === undefined) {
				return false;
			}

			const loserTid =
				matchup.home.won > matchup.away.won
					? matchup.away.tid
					: matchup.home.tid;

			const currentSeason = g.get("season");
			for (
				let season = g.get("startingSeason");
				season < currentSeason;
				season++
			) {
				const userTid = g.get("userTid", season);
				if (userTid === loserTid) {
					return true;
				}
			}

			return false;
		},

		when: "afterPlayoffs",
	},
];

export const finalSeasonAchievements: Achievement[] = [
	{
		slug: "clean_sweep",
		name: "Clean Sweep",
		desc: "Go undefeated in the regular season and playoffs.",
		category: "Season",

		async check() {
			const wonTitle = await userWonTitle();

			if (wonTitle) {
				const t = await getFormatted({
					seasonAttrs: ["won", "lost"],
					season: g.get("season"),
					tid: g.get("userTid"),
				});

				if (t && t.seasonAttrs.won >= 16 && t.seasonAttrs.lost === 0) {
					return true;
				}
			}

			return false;
		},

		when: "afterPlayoffs",
	},
	{
		slug: "living_dangerously",
		name: "Living Dangerously",
		desc: "Win every playoff game by one score or less.",
		category: "Playoffs",

		check() {
			return footballCheckLivingDangerously(8);
		},

		when: "afterPlayoffs",
	},
	{
		slug: "living_dangerously_2",
		name: "Living Dangerously 2",
		desc: "Win every playoff game by a field goal or less.",
		category: "Playoffs",

		check() {
			return footballCheckLivingDangerously(3);
		},

		when: "afterPlayoffs",
	},
];
