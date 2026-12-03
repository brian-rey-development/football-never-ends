import { idb } from "../../db/idb.ts";
import { toUI } from "../../util/toUI.ts";
import { PLAYER } from "../../../common/constants.ts";
import madeHof from "../player/madeHof.ts";

const recomputeHallOfFame = async () => {
	const tx = idb.league.transaction("players", "readwrite");

	for await (const cursor of tx.store) {
		const p = cursor.value;

		const made = p.tid === PLAYER.RETIRED && madeHof(p);

		const prev = p.hof;
		if (made) {
			p.hof = 1;
		} else {
			delete p.hof;
		}

		if (p.hof !== prev) {
			await cursor.update(p);
		}
	}

	await tx.done;

	await idb.cache.fill();
	await toUI("realtimeUpdate", [["firstRun"]]);
	console.log("Done!");
};

export default recomputeHallOfFame;
