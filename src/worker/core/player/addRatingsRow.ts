import g from "../../util/g.ts";
import type { PlayerRatings } from "@fne/football";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";

const addRatingsRow = (p: PlayerWithoutKey, injuryIndex?: number) => {
	const newRatings: PlayerRatings = {
		...last(p.ratings),
		season: g.get("season"),
		injuryIndex: undefined,
	};

	if (injuryIndex !== undefined) {
		newRatings.injuryIndex = injuryIndex;
	}

	p.ratings.push(newRatings);
};

export default addRatingsRow;
