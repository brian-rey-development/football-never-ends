import { PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import { last } from "@fne/kernel";
import playerSkills from "../player/skills.ts";

const countSkills = async () => {
	// All non-retired players
	const players = await idb.league
		.transaction("players")
		.store.index("tid")
		.getAll(IDBKeyRange.lowerBound(PLAYER.FREE_AGENT));
	const counts: Record<string, number> = {};

	for (const p of players) {
		const r = last(p.ratings);

		// Dynamically recompute, to make dev easier when changing skills formula
		const skills = playerSkills(r);

		for (const skill of skills) {
			counts[skill] = (counts[skill] ?? 0) + 1;
		}
	}
	console.table(counts);
};

export default countSkills;
