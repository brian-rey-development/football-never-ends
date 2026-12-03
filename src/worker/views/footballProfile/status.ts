import { PLAYER } from "../../../common/constants.ts";
import type { ProfileStatus } from "@fne/football";

export const profileStatus = (tid: number): ProfileStatus => {
	if (tid >= 0) {
		return "rostered";
	}
	if (tid === PLAYER.FREE_AGENT) {
		return "freeAgent";
	}
	return tid === PLAYER.RETIRED ? "retired" : "prospect";
};
