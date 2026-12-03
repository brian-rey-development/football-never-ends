import type { Player } from "../../../../common/types/player.ts";
import helpers from "../../../util/helpers.ts";
import { readWaitingPlayers, stageDelete } from "../io/db.ts";

type Kind = "pool" | "undrafted";

// Copies, because the rows read are shared with the pending state and the league worker goes on to change what it is given
const take = async (season: number, kind: Kind): Promise<Player[]> => {
	const waiting = (await readWaitingPlayers()).filter(
		({ collegeCareer }) =>
			collegeCareer?.left?.season === season && collegeCareer.left.as === kind,
	);
	stageDelete(waiting.map((p) => p.pid));
	return waiting.map((p) => helpers.deepCopy(p));
};

// The players who left college after `season` for the draft pool, as complete rows. They leave the college world with this call, so a second call gives none.
export const takeDraftClass = (season: number) => take(season, "pool");

// The players who left after `season` and were ranked just below the pool, for the free agent market after the draft
export const takeUndrafted = (season: number) => take(season, "undrafted");
