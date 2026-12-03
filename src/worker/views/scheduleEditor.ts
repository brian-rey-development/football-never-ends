import { PHASE } from "../../common/constants.ts";
import getWinner from "../../common/getWinner.ts";
import type { Game, ScheduleGameWithoutKey } from "../../common/types/game.ts";
import type { TeamFiltered } from "../../common/types/team.ts";
import { groupByUnique, maxBy, orderBy } from "../../common/utils.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import { isAllStarGame, isTradeDeadline } from "@fne/football";
import getSchedule from "../core/season/getSchedule.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";

export const formatScheduleForEditor = (
	scheduleRaw: ScheduleGameWithoutKey[],
	teams: TeamFiltered<["tid"], ["abbrev"], undefined, number>[],
	completedGames: Game[],
) => {
	const teamsByTid = groupByUnique(teams, "tid");

	const schedule = [
		...completedGames
			.filter((game) => game.day !== undefined)
			.map((game) => {
				const awayTid = game.teams[1].tid;
				const homeTid = game.teams[0].tid;
				const winner = getWinner(game.teams);

				return {
					type: "completed" as const,
					day: game.day!,
					awayAbbrev: teamsByTid[awayTid]?.seasonAttrs.abbrev ?? "???",
					awayTid,
					homeAbbrev: teamsByTid[homeTid]?.seasonAttrs.abbrev ?? "???",
					homeTid,
					forceWin: undefined,
					winnerTid:
						winner === 0 ? homeTid : winner === 1 ? awayTid : undefined,
				};
			}),
		...scheduleRaw.map((game) => {
			if (isAllStarGame(game.homeTid, game.awayTid)) {
				return {
					type: "allStarGame" as const,
					...game,
				};
			}

			if (isTradeDeadline(game.homeTid, game.awayTid)) {
				return {
					type: "tradeDeadline" as const,
					...game,
				};
			}

			return {
				type: "game" as const,
				...game,
				awayAbbrev: teamsByTid[game.awayTid]!.seasonAttrs.abbrev,
				homeAbbrev: teamsByTid[game.homeTid]!.seasonAttrs.abbrev,
			};
		}),
	];

	const schedule2: (
		| (typeof schedule)[number]
		| {
				type: "placeholder";
				day: number;
		  }
	)[] = schedule;

	return schedule2;
};

export default defineView({
	id: "scheduleEditor",
	load: async ({ updateEvents }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("gameSim") ||
			updateEvents.has("newPhase")
		) {
			const scheduleRaw = await getSchedule();

			const teams = await getFormattedAll({
				attrs: ["tid"],
				seasonAttrs: ["abbrev", "region", "name", "cid", "did"],
				season: g.get("season"),
				active: true,
			});

			let canRegenerateSchedule = g.get("phase") === PHASE.REGULAR_SEASON;
			if (canRegenerateSchedule) {
				const teams = await getFormattedAll({
					stats: ["gp"],
					season: g.get("season"),
				});

				for (const t of teams) {
					if (t.stats.gp !== 0) {
						canRegenerateSchedule = false;
						break;
					}
				}
			}

			const games = await idb.cache.games.getAll();
			const allStars = await idb.cache.allStars.get(g.get("season"));
			const allStarGameAlreadyHappened = !!allStars;

			const maxDayAlreadyPlayed = maxBy(games, "day")?.day ?? 0;

			const schedule = formatScheduleForEditor(scheduleRaw, teams, games);

			if (schedule.length === 0) {
				schedule.push({
					type: "placeholder",
					day: maxDayAlreadyPlayed + 1,
				});
			}

			return {
				allStarGame: g.get("allStarGame"),
				allStarGameAlreadyHappened,
				canRegenerateSchedule,
				maxDayAlreadyPlayed,
				schedule,
				teams: orderBy(teams, [(t) => t.seasonAttrs.abbrev]),
				tradeDeadline: g.get("tradeDeadline"),
			};
		}
	},
});
