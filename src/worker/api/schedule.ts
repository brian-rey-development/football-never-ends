import { PHASE } from "../../common/constants.ts";
import { isTradeDeadline } from "@fne/football";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import updatePlayMenu from "../util/updatePlayMenu.ts";
import { toUI } from "../util/toUI.ts";
import type { Conditions } from "../../common/types/env.ts";
import type { View } from "@fne/contract";
import { getUntilFreeAgencyWarning } from "./playMenu.ts";
import { omit } from "../../common/utils.ts";
import { storedGameAttribute } from "../../common/storeDefs.ts";
import { formatScheduleForEditor } from "../views/scheduleEditor.ts";
import { initUILocalGames } from "../util/initUILocalGames.ts";
import setGameAttributes from "../core/league/setGameAttributes.ts";
import addDaysToSchedule from "../core/season/addDaysToSchedule.ts";
import addLastDivRanks from "../core/season/addLastDivRanks.ts";
import deleteScheduledTradeDeadline from "../core/season/deleteScheduledTradeDeadline.ts";
import getSchedule from "../core/season/getSchedule.ts";
import newSchedule from "../core/season/newSchedule.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";

// The UI confirms before calling this
const regenerateSchedule = async (param: unknown, conditions: Conditions) => {
	const teams = await getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ["cid", "did", "abbrev"],
		season: g.get("season"),
		active: true,
	});

	const tids = newSchedule(await addLastDivRanks(teams), conditions);

	const schedule = addDaysToSchedule(
		tids.map(([homeTid, awayTid]) => ({
			homeTid,
			awayTid,
		})),
	);

	return formatScheduleForEditor(schedule, teams, []);
};

const setForceWin = async ({
	gid,
	tidOrTie,
}: {
	gid: number;
	tidOrTie?: number | "tie";
}) => {
	const game = await idb.cache.schedule.get(gid);
	if (!game) {
		throw new Error("Game not found");
	}

	game.forceWin = tidOrTie;
	await idb.cache.schedule.put(game);
};

const setForceWinAll = async ({
	tid,
	type,
}: {
	tid: number;
	type: "none" | "win" | "lose" | "tie";
}) => {
	const games = (await idb.cache.schedule.getAll()).filter(
		(game) => game.homeTid === tid || game.awayTid === tid,
	);
	for (const game of games) {
		if (type === "win") {
			game.forceWin = tid;
		} else if (type === "lose") {
			game.forceWin = game.homeTid === tid ? game.awayTid : game.homeTid;
		} else if (type === "tie") {
			game.forceWin = "tie";
		} else {
			delete game.forceWin;
		}
	}
	await idb.cache.schedule.putAll(games);

	await toUI("realtimeUpdate", [["gameSim"]]);
};

const toggleTradeDeadline = async () => {
	const currentPhase = g.get("phase");
	if (currentPhase === PHASE.AFTER_TRADE_DEADLINE) {
		await setGameAttributes({
			phase: PHASE.REGULAR_SEASON,
		});

		await updatePlayMenu();
		await toUI("realtimeUpdate", [["newPhase"]]);
	} else if (currentPhase === PHASE.REGULAR_SEASON) {
		await setGameAttributes({
			phase: PHASE.AFTER_TRADE_DEADLINE,
		});

		// Delete scheduled trade deadline
		const schedule = await getSchedule();
		const tradeDeadline = schedule.find((game) =>
			isTradeDeadline(game.homeTid, game.awayTid),
		);
		if (tradeDeadline) {
			await deleteScheduledTradeDeadline(tradeDeadline.gid);
		}

		await updatePlayMenu();
		await toUI("realtimeUpdate", [["newPhase"]]);
	}
};

// Normally use season.setSchedule, but this skips various checks and saves exactly what the user has edited
const setScheduleFromEditor = async ({
	regenerated,
	schedule,
}: {
	regenerated: boolean;
	schedule: View<"scheduleEditor">["schedule"];
}) => {
	if (regenerated) {
		// It's the regular season with 0 games played and we're allowed to regenerate the schedule (see canRegenerateSchedule). In that case, season.newSchedule uses the latest settings for numGames/numGamesConf/numGamesDiv/divs, both because that's what the user would want (tweaking schedule settings) and because numGamesConf/numGamesDiv are currently not wrapped. So if we know numGames or divs has changed for next season, we need to update the setting for those (and also confs for consistency) to apply to this season.
		// Originally I added this so updateClinchedPlayoffs would work correctly, but now updateClinchedPlayoffs uses the actual upcoming schedule rather than (numGames - GP) so this shouldn't affect that now. TBH I'm not sure if this matters for other things, but probably it does for something at least!
		const season = g.get("season");
		const toAdjust = ["numGames", "divs", "confs"] as const;
		for (const key of toAdjust) {
			const value = g.getRaw(key);
			if (value.length > 1) {
				const updated = helpers.deepCopy(value);

				const lastValue = updated.at(-1)!;
				if (lastValue.start === season + 1) {
					// We need to update! Either change last entry to current season, or delete 2nd-last entry and overwrite 2nd-last one with current value (if 2nd-last entry was only for this season).

					const secondLastValue = updated.at(-2)!;
					if (secondLastValue.start === season) {
						updated.pop();
						secondLastValue.value = lastValue.value;
					} else {
						lastValue.start = season;
					}

					await idb.cache.gameAttributes.put(storedGameAttribute(key, updated));
					g.setWithoutSavingToDB(key, updated);
				}
			}
		}
	}

	await idb.cache.schedule.clear();
	await idb.cache.schedule.addAll(
		schedule
			.filter(
				(game) => game.type !== "placeholder" && game.type !== "completed",
			)
			.map((game) => omit(game, ["gid", "type"])),
	);

	// This is needed in case the upcoming game was edited/deleted
	await initUILocalGames();
};

export const scheduleApi = {
	regenerateSchedule,
	setScheduleFromEditor,
	toggleTradeDeadline,
	setForceWin,
	setForceWinAll,
	getUntilFreeAgencyWarning,
};

type ScheduleApi = typeof scheduleApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends ScheduleApi {}
}
