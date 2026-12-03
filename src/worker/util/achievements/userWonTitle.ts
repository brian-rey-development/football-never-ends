import g from "../g.ts";
import { getFormatted } from "../../core/team/getFormatted.ts";

export const userWonTitle = async (season = g.get("season")) => {
	const t = await getFormatted({
		seasonAttrs: ["playoffRoundsWon"],
		season,
		tid: g.get("userTid"),
	});
	return t
		? t.seasonAttrs.playoffRoundsWon ===
				g.get("numGamesPlayoffSeries", season).length
		: false;
};
