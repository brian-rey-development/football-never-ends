import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import type { PlayerInfo } from "./PlayersForm.tsx";

const SHORT_SEASON_TYPE = {
	combined: "c",
	playoffs: "p",
	regularSeason: "r",
} as const;

export const goToComparison = (playerInfos: PlayerInfo[]) =>
	realtimeUpdate(
		[],
		helpers.leagueUrl([
			"compare_players",
			playerInfos
				.map(
					(info) =>
						`${info.p.pid}-${info.season}-${SHORT_SEASON_TYPE[info.playoffs]}`,
				)
				.join(","),
		]),
	);
