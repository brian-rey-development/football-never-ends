import { isCollegePlayer } from "../../../common/isCollegePlayer.ts";
import { last } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import { toUI } from "../../util/toUI.ts";
import { ovr as playerOvr } from "@fne/football";

type OvrChange = {
	pid: number;
	old: number;
	new: number;
	diff: number;
};

const updateAllOvrs = async () => {
	const ovrs: OvrChange[] = [];
	const tx = idb.league.transaction("players", "readwrite");

	for await (const cursor of tx.store) {
		const p = cursor.value;
		if (isCollegePlayer(p)) {
			continue;
		}

		const ratings = last(p.ratings);
		const ovr = playerOvr(ratings);
		ovrs.push({
			pid: p.pid,
			old: ratings.ovr,
			new: ovr,
			diff: ovr - ratings.ovr,
		});

		if (ratings.ovr !== ovr) {
			ratings.ovr = ovr;
			await cursor.update(p);
		}
	}

	await tx.done;
	return ovrs;
};

const recomputeOvr = async () => {
	console.table(await updateAllOvrs());
	await idb.cache.fill();
	await toUI("realtimeUpdate", [["firstRun"]]);
};

export default recomputeOvr;
