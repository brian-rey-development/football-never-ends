import { assert } from "vitest";

export const isDeepStrictEqual = (a: unknown, b: unknown) => {
	try {
		assert.deepStrictEqual(a, b);
		return true;
	} catch {
		return false;
	}
};
