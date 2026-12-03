import { randIntWith, type Rng } from "@fne/kernel";
import g from "../../util/g.ts";

const WEIGHT_RANGE = { min: 155, max: 305 };
const MALE_OL_WEIGHT_RANGE = { min: 280, max: 350 };

const genWeight = (
	hgt: number,
	stre: number = hgt,
	pos?: string,
	rng: Rng = Math.random,
) => {
	const female = g.get("gender") === "female";
	const { min, max } =
		pos === "OL" && !female ? MALE_OL_WEIGHT_RANGE : WEIGHT_RANGE;

	const weight =
		(randIntWith(rng, -20, 20) +
			((hgt + 0.5 * stre) * (max - min)) / 150 +
			min) *
		g.get("weightFactor");

	// Ratio comes from average USA stats, adjusted a bit down because they still seem to high
	return Math.round(female ? 0.75 * weight : weight);
};

export default genWeight;
