import limitRating from "./limitRating.ts";

const heightToRating = (heightInInches: number) => {
	const minHgt = 64;

	const maxHgt = 82;

	return limitRating((100 * (heightInInches - minHgt)) / (maxHgt - minHgt));
};

export default heightToRating;
