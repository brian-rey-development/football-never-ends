import { generate } from "facesjs";
import type { Rng } from "@fne/kernel";

type GenerateArgs = Parameters<typeof generate>;

// facesjs has no rng option and reads Math.random, so the global is swapped for this one synchronous call only
export const generateFaceWith = (
	rng: Rng,
	...args: GenerateArgs
): ReturnType<typeof generate> => {
	if (rng === Math.random) {
		return generate(...args);
	}
	const original = Math.random;
	Math.random = rng;
	try {
		return generate(...args);
	} finally {
		Math.random = original;
	}
};
