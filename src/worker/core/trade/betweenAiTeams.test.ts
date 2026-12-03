import { makeSeededRandom } from "@fne/kernel";
import "fake-indexeddb/auto";
import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	describe,
	test,
	vi,
} from "vitest";
import type { Executive } from "../../../common/executiveTypes.ts";
import type { Player } from "../../../common/types/player.ts";
import { makeGm, withTraits } from "../../../test/gmFixtures.ts";
import {
	resetCache,
	resetG,
	saveWorkerState,
	seedMathRandom,
	startAutoPlay,
} from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { setTraitMode } from "../executive/testing/switches.ts";
import betweenAiTeams from "./betweenAiTeams.ts";
import playerGenerate from "../player/generate.ts";
import teamGenerate from "../team/generate.ts";
import { ACTIVITY_SHARPNESS } from "../executive/testing/internals.ts";

const SEED = 4242;
const NUM_TEAMS = 32;
const PLAYERS_PER_TEAM = 3;
const USER_TID = 0;
const BUSY_TID = 3;
const IDLE_TID = 4;
const DRAWS_PER_ATTEMPT = 2;
const GOLDEN_ATTEMPTS = 12;
const SMALL_RUN = 100;
const BIG_RUN = 20000;
const NEUTRAL_TID = 5;
const WEIGHT_RATIO = 1.5 ** ACTIVITY_SHARPNESS;
const RATIO_TOLERANCE = 0.1;
const NEUTRAL_ACTIVITY = 0.5;
const NEVER_TRADABLE = 1000;
// Recorded from betweenAiTeams before the trait hook existed
const GOLDEN = [17, 29, 21, 9, 11, 23, 19, 11, 27, 20, 6, 4];

let restoreWorkerState = () => {};

// Every player is untradable, so an attempt draws the initiator and the partner and then stops without touching any state. That keeps each run independent of the last.
beforeAll(async () => {
	restoreWorkerState = saveWorkerState();
	resetG();
	const restore = seedMathRandom(SEED);
	const season = g.get("season");
	const players: Player[] = [];
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		for (let i = 0; i < PLAYERS_PER_TEAM; i++) {
			const p = playerGenerate(tid, 25, season - 2, true);
			players.push({
				...p,
				pid: tid * PLAYERS_PER_TEAM + i,
				gamesUntilTradable: NEVER_TRADABLE,
			});
		}
	}
	restore();
	await resetCache({
		players,
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
});

afterAll(() => restoreWorkerState());

afterEach(() => {
	setTraitMode("drawn");
	vi.restoreAllMocks();
	local.autoPlayUntil = undefined;
});

const hire = async (activityOf: (tid: number) => number | undefined) => {
	const gms: Executive[] = [];
	for (let tid = 1; tid < NUM_TEAMS; tid++) {
		const activity = activityOf(tid);
		if (activity !== undefined) {
			gms.push(makeGm({ eid: tid, tid, traits: withTraits({ activity }) }));
		}
	}
	await idb.cache.executives.clear();
	await idb.cache.executives.addAll(gms);
};

// The first players read after the draw belong to the team that initiates
const watchInitiators = () => {
	const tids: number[] = [];
	const original = idb.cache.players.indexGetAll.bind(idb.cache.players);
	vi.spyOn(idb.cache.players, "indexGetAll").mockImplementation(
		(index, key) => {
			if (index === "playersByTid" && typeof key === "number") {
				tids.push(key);
			}
			return original(index, key);
		},
	);
	return tids;
};

const runAttempts = async (attempts: number, seed = SEED) => {
	const rng = makeSeededRandom(seed);
	let draws = 0;
	vi.spyOn(Math, "random").mockImplementation(() => {
		draws += 1;
		return rng();
	});
	const tids = watchInitiators();
	g.setWithoutSavingToDB("aiTradesFactor", attempts);
	await betweenAiTeams();
	vi.restoreAllMocks();
	return { draws, tids };
};

const count = (tids: number[], tid: number) =>
	tids.filter((t) => t === tid).length;

describe("initiator choice", () => {
	test("neutral and absent traits draw exactly like today", async () => {
		await hire(() => undefined);
		const absent = await runAttempts(SMALL_RUN);
		await hire(() => NEUTRAL_ACTIVITY);
		const neutral = await runAttempts(SMALL_RUN);
		setTraitMode("off");
		const off = await runAttempts(SMALL_RUN);
		assert.deepStrictEqual(neutral, absent);
		assert.deepStrictEqual(off, absent);
		assert.deepStrictEqual(absent.tids.slice(0, GOLDEN_ATTEMPTS), GOLDEN);
	});

	test("one draw per attempt on both paths", async () => {
		await hire(() => NEUTRAL_ACTIVITY);
		const flat = await runAttempts(SMALL_RUN);
		await hire((tid) => (tid === BUSY_TID ? 1 : NEUTRAL_ACTIVITY));
		const weighted = await runAttempts(SMALL_RUN);
		assert.strictEqual(flat.draws, SMALL_RUN * DRAWS_PER_ATTEMPT);
		assert.strictEqual(weighted.draws, flat.draws);
	});

	test("weights bias the initiator", async () => {
		await hire((tid) => {
			if (tid === BUSY_TID) {
				return 1;
			}
			return tid === IDLE_TID ? 0 : NEUTRAL_ACTIVITY;
		});
		const { tids } = await runAttempts(BIG_RUN);
		const ratio = count(tids, BUSY_TID) / count(tids, NEUTRAL_TID);
		assert.closeTo(ratio, WEIGHT_RATIO, WEIGHT_RATIO * RATIO_TOLERANCE);
	});

	test("the user's team keeps weight 1 in autoplay", async () => {
		startAutoPlay(g.get("season"), g.get("phase"));
		await hire((tid) => (tid === BUSY_TID ? 1 : NEUTRAL_ACTIVITY));
		const { tids } = await runAttempts(BIG_RUN);
		const expected = BIG_RUN / (NUM_TEAMS + (WEIGHT_RATIO - 1));
		assert.isAbove(count(tids, USER_TID), 0.85 * expected);
		assert.isBelow(count(tids, USER_TID), 1.15 * expected);
	});
});
