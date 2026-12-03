import { makeSeededRandom } from "@fne/kernel";
import "fake-indexeddb/auto";
import { afterAll, afterEach, assert, describe, test, vi } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import { choice } from "../../../common/random.ts";
import type {
	PositionGroup,
	ExecutiveTraits,
} from "../../../common/executiveTypes.ts";
import { cleanup, createSimLeague } from "../../../test/smoke-helpers.ts";
import { SIMULATION_TIMEOUT_MS } from "../../../test/timeouts.ts";
import { startAutoPlay } from "../league/autoPlay.ts";
import connectMeta from "../../db/connectMeta.ts";
import { idb } from "../../db/idb.ts";
import { SafeIdb } from "../../db/SafeIdb.ts";
import g from "../../util/g.ts";
import type { TeamTraits } from "../executive/index.ts";
import { teamTraitsOf } from "../../../test/fixtures/teamTraits.ts";
import { setTraitMode } from "../executive/testing/switches.ts";
import { leanDraftScore, type ProspectInfo } from "./traitScore.ts";
import runPicks from "./runPicks.ts";
import {
	DRAFT_AGE_LOG_STEP,
	DRAFT_POSITION_EXPONENT,
	NEUTRAL_TRAITS,
} from "../executive/testing/internals.ts";

const CLASS_SIZE = 60;
const QB_COUNT = 6;
const PICKS = 2000;
const SEED = 7;
const SHARE_TOLERANCE_RATIO = 0.2;
const AGE_SHARE_TOLERANCE = 0.03;
const GROUPS: PositionGroup[] = ["OL", "DL", "LB", "DB", "SKILL", "ST"];
const DRAW_PICKS = 12;
const SCORE_POWER = 40;
const QUALITY_BOUND = 0.97;
const QUALITY_CLASS = 120;
const QUALITY_TRIALS = 600;
const QUALITY_TAIL_SHARE = 0.01;
const NEUTRAL_CHECKS = 200;

const teamWith = (overrides: Partial<ExecutiveTraits>) =>
	teamTraitsOf({ ...NEUTRAL_TRAITS, ...overrides });

const withPositional = (group: PositionGroup, lean: number) => ({
	positional: { ...NEUTRAL_TRAITS.positional, [group]: lean },
});

const EXTREME_HIGH: Partial<ExecutiveTraits> = {
	winNow: 1,
	positional: {
		QB: 1,
		OL: 1,
		DL: 1,
		LB: 1,
		DB: 1,
		SKILL: 1,
		ST: 1,
	},
};

const flatClass = (): ProspectInfo[] =>
	Array.from({ length: CLASS_SIZE }, (_, i) => ({
		group: i < QB_COUNT ? "QB" : GROUPS[i % GROUPS.length],
		age: i % 2 === 0 ? 21 : 22,
	}));

const drawShare = (
	prospects: ProspectInfo[],
	team: TeamTraits | undefined,
	matches: (p: ProspectInfo) => boolean,
) => {
	vi.spyOn(Math, "random").mockImplementation(makeSeededRandom(SEED));
	const scores = prospects.map((p) => leanDraftScore(1, p, team));
	let hits = 0;
	for (let i = 0; i < PICKS; i++) {
		if (matches(choice(prospects, scores))) {
			hits += 1;
		}
	}
	return hits / PICKS;
};

describe("leanDraftScore", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("no team, neutral team and absent traits give the same score for 200 prospects", () => {
		const random = makeSeededRandom(SEED);
		const neutral = teamWith({});
		for (let i = 0; i < NEUTRAL_CHECKS; i++) {
			const prospect: ProspectInfo = {
				group: GROUPS[i % GROUPS.length],
				age: 21 + (i % 2),
			};
			const score = random() * 1e6;
			assert.isTrue(
				Object.is(leanDraftScore(score, prospect, undefined), score),
			);
			assert.isTrue(Object.is(leanDraftScore(score, prospect, neutral), score));
		}
		assert.isTrue(
			Object.is(leanDraftScore(5, { group: undefined, age: 22 }, undefined), 5),
		);
	});

	test("a QB lean raises the QB share of the board", () => {
		const isQb = (p: ProspectInfo) => p.group === "QB";
		const base = QB_COUNT / CLASS_SIZE;
		const ratio = 1.1 ** DRAFT_POSITION_EXPONENT;
		const expected = (base * ratio) / (1 + base * (ratio - 1));
		const share = drawShare(
			flatClass(),
			teamWith(withPositional("QB", 1)),
			isQb,
		);
		assert.approximately(share, expected, expected * SHARE_TOLERANCE_RATIO);
		const low = drawShare(flatClass(), teamWith(withPositional("QB", 0)), isQb);
		assert.isBelow(low, base);
	});

	test("a win-now GM drafts older", () => {
		const is22 = (p: ProspectInfo) => p.age === 22;
		const young = Math.exp(-DRAFT_AGE_LOG_STEP);
		const high = drawShare(flatClass(), teamWith({ winNow: 1 }), is22);
		const low = drawShare(flatClass(), teamWith({ winNow: 0 }), is22);
		assert.approximately(high, 1 / (1 + young), AGE_SHARE_TOLERANCE);
		assert.approximately(low, young / (1 + young), AGE_SHARE_TOLERANCE);
	});

	test("a negative base is never multiplied", () => {
		const team = teamWith({ ...EXTREME_HIGH });
		const prospect: ProspectInfo = { group: "QB", age: 21 };
		assert.strictEqual(leanDraftScore(-3, prospect, team), -3);
		assert.strictEqual(leanDraftScore(0, prospect, team), 0);
	});

	test("a prospect without a position group only gets the age lean", () => {
		const team = teamWith({ winNow: 1 });
		const aged = leanDraftScore(1, { group: undefined, age: 22 }, team);
		assert.strictEqual(aged, 1);
		const young = leanDraftScore(1, { group: undefined, age: 21 }, team);
		assert.approximately(young, Math.exp(-DRAFT_AGE_LOG_STEP), 1e-12);
	});

	test("the lean is bounded, the chosen value stays near the best", () => {
		const random = makeSeededRandom(SEED);
		const prospects = Array.from({ length: QUALITY_CLASS }, (_, i) => ({
			info: {
				group: i % 3 === 0 ? ("QB" as const) : GROUPS[i % GROUPS.length],
				age: 21 + (i % 2),
			} satisfies ProspectInfo,
			value: 40 + random() * 40,
		}));
		const team = teamWith({ ...EXTREME_HIGH });
		vi.spyOn(Math, "random").mockImplementation(makeSeededRandom(SEED + 1));
		const tail = (lean: TeamTraits | undefined) => {
			let misses = 0;
			for (let t = 0; t < QUALITY_TRIALS; t++) {
				const scores = prospects.map((p) =>
					leanDraftScore((p.value / 50) ** SCORE_POWER, p.info, lean),
				);
				const chosen = choice(prospects, scores);
				const best = Math.max(...prospects.map((p) => p.value));
				if (chosen.value < best * QUALITY_BOUND) {
					misses += 1;
				}
			}
			return misses / QUALITY_TRIALS;
		};
		assert.isAtMost(tail(team), tail(undefined) + QUALITY_TAIL_SHARE * 5);
	});
});

describe("runPicks with trait context", () => {
	afterEach(() => {
		setTraitMode("drawn");
		vi.restoreAllMocks();
	});
	afterAll(cleanup);

	test(
		"one draw per pick under neutral and extreme",
		async () => {
			// Another file in this worker may have closed the meta database it left behind
			idb.league = undefined as never;
			idb.meta = new SafeIdb(connectMeta);
			await createSimLeague();
			await startAutoPlay(2016, PHASE.DRAFT, {});
			g.setWithoutSavingToDB("userTids", []);
			const countsFor = async (mode: "neutral" | "off" | "extreme") => {
				setTraitMode(mode);
				const spy = vi.spyOn(Math, "random");
				const counts: number[] = [];
				for (let i = 0; i < DRAW_PICKS; i++) {
					spy.mockClear();
					await runPicks({ type: "onePick" });
					counts.push(spy.mock.calls.length);
				}
				spy.mockRestore();
				return counts;
			};
			const neutral = await countsFor("neutral");
			const extreme = await countsFor("extreme");
			const off = await countsFor("off");
			assert.deepStrictEqual(neutral, Array(DRAW_PICKS).fill(1));
			assert.deepStrictEqual(extreme, neutral);
			assert.deepStrictEqual(off, neutral);
		},
		SIMULATION_TIMEOUT_MS,
	);
});
