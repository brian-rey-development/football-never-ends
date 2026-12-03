import value from "./value.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import updateOvrMeanStd from "./updateOvrMeanStd.ts";

// If we're repeating the season, potential and age don't matter. But for the one that resets rosters every year, pretend they do, cause it's fun to consider what trades might be possible and then have them reset. Eventually this should be an option.
const isRepeatingPlayers = () =>
	Object.hasOwn(g, "repeatSeason") && g.get("repeatSeason")?.type === "players";

const updateValues = async (p: PlayerWithoutKey) => {
	await updateOvrMeanStd();

	const options = { ovrMean: local.playerOvrMean, ovrStd: local.playerOvrStd };
	p.valueNoPot = value(p, { ...options, noPot: true });
	p.value = isRepeatingPlayers() ? p.valueNoPot : value(p, options);
};

export default updateValues;
