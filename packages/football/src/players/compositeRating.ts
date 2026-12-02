import { clamp } from "@fne/kernel";
import type { RatingKey } from "../types.ts";

const factorOf = (
	ratings: Record<RatingKey, number>,
	component: string | number,
): number => {
	if (typeof component === "number") {
		return component;
	}
	const rating: number | undefined = ratings[component as RatingKey];
	if (rating === undefined) {
		throw new Error(`Undefined value for rating "${component}"`);
	}
	return rating;
};

export const compositeRating = (
	ratings: Record<RatingKey, number>,
	components: (string | number)[],
	weights: number[] | undefined,
): number => {
	let numerator = 0;
	let denominator = 0;

	for (let i = 0; i < components.length; i++) {
		const factor = factorOf(ratings, components[i]!);
		const weight = weights?.[i] ?? 1;
		numerator += factor * weight;
		denominator += 100 * weight;
	}

	return clamp(numerator / denominator, 0, 1);
};
