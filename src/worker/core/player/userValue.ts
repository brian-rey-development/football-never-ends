import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { loadScoutingLevels } from "../scouting/estimate/levels.ts";
import updateOvrMeanStd from "./updateOvrMeanStd.ts";
import value from "./value.ts";

// What the user's team thinks a player is worth. Computed when needed rather than stored, because it changes whenever the user's scouting level changes or the player changes teams, and nothing would tell a stored copy to update.
export const loadUserValueInputs = async () => {
	await updateOvrMeanStd();
	await loadScoutingLevels([g.get("userTid")]);
};

// loadUserValueInputs must have run first
export const getUserValue = (p: PlayerWithoutKey, noPot = false) =>
	value(p, {
		fuzz: true,
		noPot,
		ovrMean: local.playerOvrMean,
		ovrStd: local.playerOvrStd,
	});
