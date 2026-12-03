import { rangeFromSd, rangeFromTuple, type Range } from "@fne/kernel";

const field = (row: object, key: string): unknown =>
	Object.getOwnPropertyDescriptor(row, key)?.value;

export const numberField = (row: object, key: string) => {
	const value = field(row, key);
	return typeof value === "number" ? value : undefined;
};

export const textField = (row: object, key: string) => {
	const value = field(row, key);
	return typeof value === "string" ? value : undefined;
};

const boundsField = (row: object, key: string) => {
	const value = field(row, key);
	return Array.isArray(value) &&
		typeof value[0] === "number" &&
		typeof value[1] === "number"
		? ([value[0], value[1]] as const)
		: undefined;
};

const sdOf = (ratings: object, key: string) => {
	const sds = field(ratings, "ratingSds");
	return typeof sds === "object" && sds !== null
		? numberField(sds, key)
		: undefined;
};

// Football workers send a scout's view: ability and potential with their bounds, every other rating with the scouts' uncertainty for it
export const scoutedRating = (
	ratings: object,
	key: string,
): Range | undefined => {
	if (key === "ovr" || key === "pot") {
		return rangeFromTuple(
			numberField(ratings, key),
			boundsField(ratings, `${key}Range`),
		);
	}
	const est = numberField(ratings, key);
	return est === undefined
		? undefined
		: rangeFromSd(est, sdOf(ratings, key) ?? 0);
};
