import { PLAYER } from "../../../common/constants.ts";
import { COMPOSITE_WEIGHTS } from "@fne/football";
import { idb } from "../../db/idb.ts";
import { last } from "@fne/kernel";
import { compositeRating } from "@fne/football";

const compositeRatingDists = async () => {
	// All non-retired players
	const players = await idb.league
		.transaction("players")
		.store.index("tid")
		.getAll(IDBKeyRange.lowerBound(PLAYER.FREE_AGENT));
	const compositeRatings = players
		.map((p) => {
			return compositeRating(
				last(p.ratings),
				COMPOSITE_WEIGHTS.shootingThreePointer!.ratings,
				COMPOSITE_WEIGHTS.shootingThreePointer!.weights,
			);
		})
		.sort((a, b) => b - a);
	console.log(compositeRatings);
};

export default compositeRatingDists;
