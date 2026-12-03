import type { GameAttributesLeague } from "./types/gameAttributes.ts";

// Rows come from stores that may predate the current settings, so keys can be missing or still wrapped in their history. Callers that read old keys narrow them themselves
export const gameAttributesArrayToObject = <
	T extends object = GameAttributesLeague,
>(
	array: {
		key: string;
		value: unknown;
	}[],
) => {
	const object: T = Object.create(null);
	for (const { key, value } of array) {
		Object.assign(object, { [key]: value });
	}

	return object;
};
