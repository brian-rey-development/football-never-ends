import type { ScheduleGame } from "../../../common/types/game.ts";
import { isAllStarGame } from "@fne/football";
import getSchedule from "../season/getSchedule.ts";

const nextGameIsAllStar = async (schedule?: ScheduleGame[]) => {
	const schedule2 = schedule ?? (await getSchedule());
	const game = schedule2[0];
	return game !== undefined && isAllStarGame(game.homeTid, game.awayTid);
};

export default nextGameIsAllStar;
