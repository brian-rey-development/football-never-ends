import { makeSeededRandom, last } from "@fne/kernel";
import "fake-indexeddb/auto";
import { afterAll, afterEach, assert, beforeAll, describe, test } from "vitest";
import type { Player } from "../../../common/types/player.ts";
import type { ExecutiveTraits } from "../../../common/executiveTypes.ts";
import { makeGm, withTraits } from "../../../test/gmFixtures.ts";
import {
	resetCache,
	resetG,
	saveWorkerState,
	seedMathRandom,
} from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { setTraitMode } from "../executive/testing/switches.ts";
import playerGenerate from "../player/generate.ts";
import checkRosterSizes from "./checkRosterSizes.ts";
import teamGenerate from "./generate.ts";
import { type TraitMode } from "../executive/testing/internals.ts";
import { NEUTRAL_TRAITS } from "../executive/testing/internals.ts";

const AI_TID = 1;
const USER_TID = 0;
const NUM_TEAMS = 2;
const DRAFT_YEAR = 2015;
const OVER_BY = 4;
const BATTERY_ROSTERS = 200;
const BATTERY_SEED = 4242;
const VALUE_LOW = 30;
const VALUE_SPAN = 30;
const DRAFTEE_VALUE = 40;
const ACQUIRED_VALUE = 40.5;
const DROP_LOYALTY_BOUND = 1.3;
const MIN_PLAYERS_FOR_USER = 47;

let restoreWorkerState = () => {};

beforeAll(() => {
	restoreWorkerState = saveWorkerState();
});

afterEach(() => {
	setTraitMode("drawn");
});

afterAll(() => restoreWorkerState());

type Spec = { value: number; drafted: boolean };

const makePlayer = (tid: number, spec: Spec): Player => {
	const p = playerGenerate(tid, 25, DRAFT_YEAR, true);
	last(p.ratings).pos = "WR";
	p.value = spec.value;
	p.valueNoPot = spec.value;
	p.draft = {
		...p.draft,
		tid: spec.drafted ? AI_TID : AI_TID + 1,
		year: DRAFT_YEAR,
	};
	return { ...p, pid: 0 };
};

const setup = async (specs: Spec[], traits: ExecutiveTraits) => {
	resetG();
	g.setWithoutSavingToDB("numTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("numActiveTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("godMode", true);
	const players = specs.map((spec, i) => ({
		...makePlayer(AI_TID, spec),
		pid: i + 1,
	}));
	const userPlayers = Array.from({ length: MIN_PLAYERS_FOR_USER }, (_, i) => ({
		...makePlayer(USER_TID, { value: VALUE_LOW, drafted: false }),
		pid: specs.length + i + 1,
	}));
	await resetCache({
		players: [...players, ...userPlayers],
		executives: [makeGm({ eid: 1, tid: AI_TID, traits })],
		teams: helpers.getTeamsDefault().slice(0, NUM_TEAMS).map(teamGenerate),
	});
};

const releasedOrder = async () => {
	const events = await idb.cache.events.getAll();
	return events
		.filter((event) => event.type === "release")
		.sort((a, b) => (a.eid ?? 0) - (b.eid ?? 0))
		.map((event) => event.pids?.[0]);
};

const cutDown = async (
	specs: Spec[],
	traits: ExecutiveTraits,
	mode: TraitMode = "drawn",
) => {
	setTraitMode(mode);
	await setup(specs, traits);
	await checkRosterSizes("other");
	const remaining = await idb.cache.players.indexGetAll("playersByTid", AI_TID);
	return {
		order: await releasedOrder(),
		remaining: remaining.map((p) => p.pid).sort((a, b) => a - b),
	};
};

const randomRoster = (rng: () => number): Spec[] =>
	Array.from({ length: g.get("maxRosterSize") + OVER_BY }, () => ({
		value: VALUE_LOW + rng() * VALUE_SPAN,
		drafted: rng() < 0.5,
	}));

const withEndowment = (endowment: number) => withTraits({ endowment });

describe("cut-down loyalty", () => {
	test("off and neutral release the same players in the same order", async () => {
		const restore = seedMathRandom(BATTERY_SEED);
		const rng = makeSeededRandom(BATTERY_SEED);
		resetG();
		for (let i = 0; i < BATTERY_ROSTERS; i++) {
			const specs = randomRoster(rng);
			const off = await cutDown(specs, NEUTRAL_TRAITS, "off");
			const neutral = await cutDown(specs, NEUTRAL_TRAITS, "neutral");
			assert.strictEqual(off.order.length, OVER_BY);
			assert.deepStrictEqual(neutral, off, `roster ${i}`);
		}
		restore();
	});

	test("a high endowment GM keeps a marginal draftee", async () => {
		const specs = [
			{ value: DRAFTEE_VALUE, drafted: true },
			{ value: ACQUIRED_VALUE, drafted: false },
			...Array.from({ length: g.get("maxRosterSize") - 1 }, () => ({
				value: VALUE_LOW + VALUE_SPAN,
				drafted: false,
			})),
		];
		resetG();
		const draftee = 1;
		const acquired = 2;
		const loyal = await cutDown(specs, withEndowment(1));
		assert.deepStrictEqual(loyal.order, [acquired]);
		assert.include(loyal.remaining, draftee);
		const cold = await cutDown(specs, withEndowment(0));
		assert.deepStrictEqual(cold.order, [draftee]);
	});

	test("loyalty only reorders players whose values are within its bound", async () => {
		const rng = makeSeededRandom(BATTERY_SEED + 1);
		resetG();
		for (const endowment of [0, 1]) {
			for (let i = 0; i < BATTERY_ROSTERS; i++) {
				const specs = randomRoster(rng);
				const result = await cutDown(specs, withEndowment(endowment));
				const valueOf = (pid: number | undefined) => specs[pid! - 1]!.value;
				for (const released of result.order) {
					for (const kept of result.remaining) {
						assert.isAtMost(
							valueOf(released),
							valueOf(kept) * DROP_LOYALTY_BOUND,
						);
					}
				}
			}
		}
	});

	test("the roster limit is still met", async () => {
		const rng = makeSeededRandom(BATTERY_SEED + 2);
		resetG();
		for (let i = 0; i < 20; i++) {
			const result = await cutDown(randomRoster(rng), withEndowment(1));
			assert.strictEqual(result.order.length, OVER_BY);
			assert.strictEqual(result.remaining.length, g.get("maxRosterSize"));
		}
	});

	test("a team without a GM releases the lowest values, as before", async () => {
		const specs = randomRoster(makeSeededRandom(BATTERY_SEED + 3));
		const result = await cutDown(specs, withEndowment(1), "off");
		const lowest = specs
			.map((spec, i) => ({ ...spec, pid: i + 1 }))
			.sort((a, b) => a.value - b.value)
			.slice(0, OVER_BY)
			.map((spec) => spec.pid);
		assert.deepStrictEqual(result.order, lowest);
	});
});
