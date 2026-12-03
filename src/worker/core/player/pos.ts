import { type RatingKey, POSITIONS, ovr } from "@fne/football";
import { NOT_REAL_POSITIONS } from "../../../common/constants.ts";
const pos = (ratings: Record<RatingKey, number> & { pos: string }): string => {
	const positions = POSITIONS.filter((pos2) => !NOT_REAL_POSITIONS.has(pos2));
	const ovrs = positions.map((position) => ovr(ratings, position));
	let ind = 0;
	let max = 0;

	for (const [i, ovr] of ovrs.entries()) {
		if (ovr > max) {
			max = ovr;
			ind = i;
		}
	}

	return positions[ind]!;
};

export default pos;
