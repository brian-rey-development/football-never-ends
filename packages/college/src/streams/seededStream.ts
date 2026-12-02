import { makeSeededRandom, type Rng } from "@fne/kernel";

// College work draws only from the rng it is handed, so the same seed replays the same run and the global Math.random is never touched.
export const withSeededStream = <T>(seed: number, run: (rng: Rng) => T): T =>
	run(makeSeededRandom(seed));
