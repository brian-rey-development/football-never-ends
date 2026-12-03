import limitRating from "./limitRating.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { RATINGS } from "@fne/football";
import { randInt } from "../../../common/random.ts";
import { last } from "@fne/kernel";

const bonus = (p: PlayerWithoutKey, amount?: number) => {
	const ratings = last(p.ratings);

	for (const key of RATINGS) {
		const boost = amount ?? randInt(0, 10);
		ratings[key] = limitRating(ratings[key] + boost);
	}
};

export default bonus;
