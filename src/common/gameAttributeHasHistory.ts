import type {
	GameAttributesLeague,
	GameAttributeWithHistory,
} from "./types/gameAttributes.ts";

export const gameAttributeHasHistory = <
	T extends GameAttributesLeague[keyof GameAttributesLeague],
>(
	gameAttribute: T | GameAttributeWithHistory<T>,
): gameAttribute is GameAttributeWithHistory<T> => {
	if (!Array.isArray(gameAttribute)) {
		return false;
	}
	const first: unknown = gameAttribute[0];
	if (typeof first !== "object" || first === null || !("start" in first)) {
		return false;
	}
	// null check is for league files before importing, since there is no -Infinity in JSON
	return typeof first.start === "number" || first.start === null;
};
