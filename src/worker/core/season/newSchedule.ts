import type { Conditions } from "../../../common/types/env.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import { getRealSchedule } from "./getRealSchedule.ts";
import { getNflSchedule } from "./nflSchedule.ts";
import newScheduleGood from "./newScheduleGood.ts";
import { ALL_STAR_GAME_TIDS, TRADE_DEADLINE_TIDS } from "@fne/football";

type ScheduleTeam = {
	seasonAttrs: {
		cid: number;
		did: number;
	};
	tid: number;
	lastDivRank?: number;
};

const isSpecialGame = (game: [number, number]) => game.some((tid) => tid < 0);

// Days are cut where a team repeats, so this finds the first day that starts at or after ind. A special day placed mid-day would split that day and merge the leftover games into the next one.
const dayStartAtOrAfter = (tids: [number, number][], ind: number) => {
	const seen = new Set<number>();
	for (const [i, game] of tids.entries()) {
		const startsDay = isSpecialGame(game) || game.some((tid) => seen.has(tid));
		if (startsDay && i >= ind) {
			return i;
		}
		if (startsDay) {
			seen.clear();
		}
		for (const tid of isSpecialGame(game) ? [] : game) {
			seen.add(tid);
		}
	}
	return tids.length;
};

// Adds the trade deadline and All-Star Game to the regular season matchups, in place. With betweenDays, each lands where a day starts.
const addSpecialGames = (tids: [number, number][], betweenDays = false) => {
	const at = (share: number) => {
		const ind = Math.round(share * tids.length);
		return betweenDays ? dayStartAtOrAfter(tids, ind) : ind;
	};

	const tradeDeadline = g.get("tradeDeadline");
	if (tradeDeadline < 1) {
		tids.splice(at(tradeDeadline), 0, [...TRADE_DEADLINE_TIDS]);
	}

	const allStarGame = g.get("allStarGame");
	if (allStarGame !== null && allStarGame >= 0) {
		tids.splice(at(allStarGame), 0, [...ALL_STAR_GAME_TIDS]);
	}
};

/**
 * The full regular season schedule as [homeTid, awayTid], including special games like the trade deadline and All-Star Game. warning is set if the schedule settings couldn't be met.
 */
export const genSchedule = (
	teams: ScheduleTeam[],
): { tids: [number, number][]; warning?: string } => {
	const nflTids = getNflSchedule(teams);
	if (nflTids) {
		addSpecialGames(nflTids, true);
		return { tids: nflTids };
	}

	// Already includes special games, placed between days
	const realTids = getRealSchedule(teams);
	if (realTids) {
		return { tids: realTids };
	}

	const { tids, warning } = newScheduleGood(teams);
	addSpecialGames(tids);
	return { tids, warning };
};

const newSchedule = (teams: ScheduleTeam[], conditions?: Conditions) => {
	const { tids, warning } = genSchedule(teams);

	if (warning !== undefined) {
		// console.log(g.get("season"), warning);
		logEvent(
			{
				type: "info",
				text: `Your <a href="${helpers.leagueUrl([
					"settings",
				])}">schedule settings (# Games, # Division Games, and # Conference Games)</a> combined with your teams/divs/confs cannot be handled by the schedule generator, so instead it will generate round robin matchups between all your teams. Message from the schedule generator: "${warning}"`,
				saveToDb: false,
			},
			conditions,
		);
	}

	return tids;
};

export default newSchedule;
