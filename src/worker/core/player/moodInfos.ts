import g from "../../util/g.ts";
import moodInfo, { type MoodOverrides } from "./moodInfo.ts";
import type { Player } from "../../../common/types/player.ts";

// Computes moodInfo for both userTid and current team
const moodInfos = async (p: Player, overrides: MoodOverrides = {}) => {
	const userTid = g.get("userTid");

	const user = await moodInfo(p, userTid, overrides);

	let current;
	if (p.tid === userTid) {
		current = user;
	} else if (p.tid >= 0) {
		current = await moodInfo(p, p.tid, overrides);
	}

	return {
		user,
		current,
	};
};

export default moodInfos;
