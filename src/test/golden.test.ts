import { makeSeededRandom } from "@fne/kernel";
import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	test,
	vi,
} from "vitest";
import { resetTestState } from "./resetState.ts";
import g from "../worker/util/g.ts";
import { envFlag, readText, writeText } from "./engine/calibrationNode.ts";
import {
	simulate,
	type GameRunResult,
	type SimData,
} from "../../analysis/calibration-football/sim/calibrationSim.ts";

const GOLDEN_PATH = new URL("./golden.json", import.meta.url);
const TEST_TIMEOUT_MS = 120 * 1000;

const RUNS = [
	{ name: "seed7x3", seed: 7, games: 3 },
	{ name: "seed11x200", seed: 11, games: 200 },
] as const;

const HASH_SEEDS = [0xdeadbeef, 0x41c6ce57] as const;
const HASH_MIX = [2654435761, 1597334677, 2246822507, 3266489909] as const;
const HIGH_BITS = 2097152;
const LOW_MASK = HIGH_BITS - 1;

// cyrb53, enough to notice any change in a serialized run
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

type RunName = (typeof RUNS)[number]["name"];
type RunDigest = { digest: string; draws: number };
type Golden = Partial<Record<RunName, RunDigest>> & { neutral3x1?: string };

const countingRandom = (seed: number) => {
	const random = makeSeededRandom(seed);
	const counter = { draws: 0 };
	vi.spyOn(Math, "random").mockImplementation(() => {
		counter.draws += 1;
		return random();
	});
	return counter;
};

const digestOf = (data: SimData, gameHashes: string[]) =>
	hash(
		JSON.stringify({
			gameHashes,
			games: data.games,
			plays: data.plays,
			fourthDowns: data.fourthDowns,
			twoPoints: data.twoPoints,
			snapLog: data.snapLog,
			nullifiedSnaps: data.nullifiedSnaps,
		}),
	);

// The digests were recorded while every result carried an always-empty clutchPlays after team, so it is put back in the same place before hashing
const pinnedShape = ({
	gid,
	day,
	overtimes,
	team,
	...rest
}: GameRunResult) => ({
	gid,
	day,
	overtimes,
	team,
	clutchPlays: [],
	...rest,
});

// Hashes each game as it finishes, so 200 play-by-plays are never held in memory at once
const runSeeded = async (seed: number, games: number): Promise<RunDigest> => {
	const counter = countingRandom(seed);
	const gameHashes: string[] = [];
	const data = await simulate(games, {
		onResult: (result) =>
			gameHashes.push(hash(JSON.stringify(pinnedShape(result)))),
	});
	return { digest: digestOf(data, gameHashes), draws: counter.draws };
};

const readGolden = async (): Promise<Golden> =>
	JSON.parse(await readText(GOLDEN_PATH)) as Golden;

const writeGolden = (golden: Golden) =>
	writeText(GOLDEN_PATH, `${JSON.stringify(golden, null, "\t")}\n`);

const isUpdateMode = () => envFlag("UPDATE_GOLDEN");

const checkRun = async (name: RunName, run: RunDigest) => {
	const expected = (await readGolden())[name];
	expect(
		run,
		`golden mismatch for ${name}: expected ${expected?.digest} (${expected?.draws} draws), got ${run.digest} (${run.draws} draws)`,
	).toEqual(expected);
};

const defineRunTest = (actual: Golden, spec: (typeof RUNS)[number]) =>
	test(
		`${spec.name} matches the committed digest`,
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const run = await runSeeded(spec.seed, spec.games);
			actual[spec.name] = run;
			if (!isUpdateMode()) {
				await checkRun(spec.name, run);
			}
		},
	);

// Pins the football game engine. When this fails after a refactor the refactor changed behavior. Run with UPDATE_GOLDEN=1 only when the engine is meant to change.
describe("golden football game sim", () => {
	const actual: Golden = {};

	// Each run starts from what a fresh worker has, so no earlier file or run decides its digest
	beforeEach(resetTestState);

	afterEach(() => {
		vi.restoreAllMocks();
	});

	afterAll(async () => {
		g.setWithoutSavingToDB("godMode", false);
		if (isUpdateMode()) {
			await writeGolden({ ...(await readGolden()), ...actual });
		}
	});

	RUNS.forEach((spec) => defineRunTest(actual, spec));
});
