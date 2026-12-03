import { makeSeededRandom } from "@fne/kernel";
import { afterAll, describe, expect, test, vi } from "vitest";
import g from "../../worker/util/g.ts";
import { envFlag } from "./calibrationNode.ts";
import { simulate } from "../../../analysis/calibration-football/sim/calibrationSim.ts";
import { GameSim } from "@fne/football/sim";
import { PlayValuer } from "@fne/football/sim";

const GAMES = 3;
const SEED = 7;
const TEST_TIMEOUT_MS = 60 * 1000;
const BENCH_GAMES = 1500;
const BENCH_TIMEOUT_MS = 20 * 60 * 1000;

const HASH_SEEDS = [0xdeadbeef, 0x41c6ce57] as const;
const HASH_MIX = [2654435761, 1597334677, 2246822507, 3266489909] as const;
const HIGH_BITS = 2097152;
const LOW_MASK = HIGH_BITS - 1;

// cyrb53, enough to notice any change in the serialized run
const hash = (text: string) => {
	let h1: number = HASH_SEEDS[0];
	let h2: number = HASH_SEEDS[1];
	for (let i = 0; i < text.length; i += 1) {
		const ch = text.charCodeAt(i);
		h1 = Math.imul(h1 ^ ch, HASH_MIX[0]);
		h2 = Math.imul(h2 ^ ch, HASH_MIX[1]);
	}
	h1 =
		Math.imul(h1 ^ (h1 >>> 16), HASH_MIX[2]) ^
		Math.imul(h2 ^ (h2 >>> 13), HASH_MIX[3]);
	h2 =
		Math.imul(h2 ^ (h2 >>> 16), HASH_MIX[2]) ^
		Math.imul(h1 ^ (h1 >>> 13), HASH_MIX[3]);
	return (HIGH_BITS * (LOW_MASK & h2) + (h1 >>> 0)).toString(16);
};

const originalRandom = Math.random;

const seededDigest = async () => {
	Math.random = makeSeededRandom(SEED);
	const data = await simulate(GAMES);
	return hash(
		JSON.stringify({
			games: data.games,
			plays: data.plays,
			fourthDowns: data.fourthDowns,
			twoPoints: data.twoPoints,
		}),
	);
};

// Advanced stats only measure plays, so a seeded run must keep every play and score it had before they existed
describe("advanced stats determinism", () => {
	afterAll(() => {
		Math.random = originalRandom;
		g.setWithoutSavingToDB("godMode", false);
	});

	// Compared with the same base run with valuation switched off, so the test guards this code and not later engine changes
	test(
		"valuing plays leaves every play and score of a seeded run unchanged",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const on = await seededDigest();
			vi.spyOn(PlayValuer.prototype, "snap").mockReturnValue(undefined);
			vi.spyOn(PlayValuer.prototype, "end").mockReturnValue(undefined);
			vi.spyOn(GameSim.prototype, "finishAdvancedStats").mockReturnValue();
			const off = await seededDigest();
			vi.restoreAllMocks();
			expect(on).toBe(off);
		},
	);

	test.skipIf(!envFlag("BENCH"))(
		"time to simulate a fixed set of games",
		{ timeout: BENCH_TIMEOUT_MS },
		async () => {
			Math.random = makeSeededRandom(SEED);
			const start = performance.now();
			await simulate(BENCH_GAMES);
			const seconds = (performance.now() - start) / 1000;
			console.log(`BENCH ${BENCH_GAMES} games ${seconds.toFixed(1)}s`);
		},
	);
});
