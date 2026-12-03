import { makeSeededRandom, last } from "@fne/kernel";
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
import { makeGm, withTraits } from "../../../test/gmFixtures.ts";
import { teamTraitsOf } from "../../../test/fixtures/teamTraits.ts";
import {
	mockIDBLeague,
	resetCache,
	resetG,
	saveWorkerState,
	seedMathRandom,
} from "../../../test/helpers.ts";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import type { TraitContext } from "../executive/index.ts";
import { setTraitMode } from "../executive/testing/switches.ts";
import * as pickValues from "../trade/getPickValues.ts";
import develop from "../player/develop.ts";
import { ValueChangeCalculator } from "./ValueChangeCalculator.ts";
import {
	getRiskDiscount,
	MAX_RISK_DISCOUNT,
} from "./valueChange/riskAversion.ts";
import {
	getContractsFactor,
	getStrategyFactor,
} from "./valueChange/strategy.ts";
import { EMPTY_TRAIT_CONTEXT } from "../executive/gm/index.ts";
import { loadStaffContext } from "../executive/coach/index.ts";
import { getTeamEstimate } from "../scouting/estimate/levels.ts";
import type { Player } from "../../../common/types/player.ts";
import playerGenerate from "../player/generate.ts";
import updateValues from "../player/updateValues.ts";
import teamGenerate from "./generate.ts";
import { type TraitMode } from "../executive/testing/internals.ts";
import { NEUTRAL_TRAITS } from "../executive/testing/internals.ts";

const SEED = 31337;
const TRADE_SEED = 777;
const NUM_TEAMS = 32;
const PLAYERS_PER_TEAM = 25;
const NUM_ROUNDS = 2;
const NUM_TRADES = 200;
const MAX_ASSETS = 3;
const MAX_PICKS = 2;
const EVALUATIONS = 50;
const OWNER_TID = 10;
const PARTNER_TID = 11;
const FIRST_AGE = 21;
const NUM_AGES = 12;
const MEAN = 48;
// Low enough that the young star has a clearly positive value, since the factors only act on those
const LOW_MEAN = 30;

let restoreWorkerState = () => {};
const dpidsByTid: number[][] = [];

const pidOf = (tid: number, i: number) => tid * PLAYERS_PER_TEAM + i;

beforeAll(async () => {
	restoreWorkerState = saveWorkerState();
	resetG();
	const restore = seedMathRandom(SEED);
	const season = g.get("season");
	const players: Player[] = [];
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		for (let i = 0; i < PLAYERS_PER_TEAM; i++) {
			const age = FIRST_AGE + (i % NUM_AGES);
			const p = playerGenerate(tid, age, season - 2, true);
			develop(p, 0);
			players.push({ ...p, pid: pidOf(tid, i) });
		}
	}
	restore();

	const traitsByTeam = (tid: number) =>
		withTraits({
			winNow: ((tid * 7) % 10) / 9,
			pickValue: ((tid * 3) % 10) / 9,
			riskTolerance: ((tid * 5) % 10) / 9,
			capDiscipline: ((tid * 9) % 10) / 9,
			endowment: ((tid * 4) % 10) / 9,
		});
	const executives = Array.from({ length: NUM_TEAMS }, (_, tid) =>
		makeGm({ eid: tid + 1, tid, traits: traitsByTeam(tid) }),
	);
	await resetCache({
		players,
		executives,
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
	idb.league = mockIDBLeague();
	local.playerOvrMean = MEAN;
	local.playerOvrStd = 11;
	local.playerOvrMeanStdStale = false;
	for (const p of await idb.cache.players.getAll()) {
		await updateValues(p);
		await idb.cache.players.put(p);
	}
	const levels: Record<number, number> = {};
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		levels[tid] = DEFAULT_LEVEL;
		dpidsByTid[tid] = [];
		for (let round = 1; round <= NUM_ROUNDS; round++) {
			dpidsByTid[tid]!.push(
				await idb.cache.draftPicks.add({
					tid,
					originalTid: tid,
					round,
					pick: 0,
					season,
				}),
			);
		}
	}
	setScoutingLevels(levels);
});

afterEach(async () => {
	setTraitMode("drawn");
	vi.restoreAllMocks();
	await setStrategy(OWNER_TID, "rebuilding");
});

afterAll(() => restoreWorkerState());

type Trade = Parameters<ValueChangeCalculator["evaluate"]>[0];

const pickSome = <T>(rng: () => number, items: T[], max: number, min = 0) => {
	const count = min + Math.floor(rng() * (max - min + 1));
	const pool = [...items];
	const out: T[] = [];
	for (let i = 0; i < count && pool.length > 0; i++) {
		out.push(...pool.splice(Math.floor(rng() * pool.length), 1));
	}
	return out;
};

const rosterPids = (tid: number) =>
	Array.from({ length: PLAYERS_PER_TEAM }, (_, i) => pidOf(tid, i));

const randomTrades = (): Trade[] => {
	const rng = makeSeededRandom(TRADE_SEED);
	return Array.from({ length: NUM_TRADES }, () => {
		const tid = 1 + Math.floor(rng() * (NUM_TEAMS - 1));
		const partner =
			1 + ((tid + Math.floor(rng() * (NUM_TEAMS - 2))) % (NUM_TEAMS - 1));
		const other = partner === tid ? (tid % (NUM_TEAMS - 1)) + 1 : partner;
		return {
			tid,
			pidsAdd: pickSome(rng, rosterPids(other), MAX_ASSETS, 1),
			pidsRemove: pickSome(rng, rosterPids(tid), MAX_ASSETS, 1),
			dpidsAdd: pickSome(rng, dpidsByTid[other]!, MAX_PICKS),
			dpidsRemove: pickSome(rng, dpidsByTid[tid]!, MAX_PICKS),
			tradingPartnerTid: other,
		};
	});
};

const evaluateAll = async (
	trades: Trade[],
	mode: TraitMode,
	quick: boolean,
) => {
	setTraitMode(mode);
	const calculator = new ValueChangeCalculator({ quick });
	const values: number[] = [];
	for (const trade of trades) {
		values.push(await calculator.evaluate(trade));
	}
	return values;
};

// The aggregate neutrality battery. Later tasks re-run it after each multiplier lands.
export const assertNeutralityBattery = async () => {
	const trades = randomTrades();
	for (const quick of [true, false]) {
		const off = await evaluateAll(trades, "off", quick);
		const neutral = await evaluateAll(trades, "neutral", quick);
		for (const [i, value] of off.entries()) {
			assert.isTrue(
				Object.is(value, neutral[i]),
				`quick ${quick}, trade ${i}: ${value} vs ${neutral[i]}`,
			);
		}
	}
};

const trade = (overrides: Partial<Trade> = {}): Trade => ({
	tid: OWNER_TID,
	pidsAdd: [pidOf(PARTNER_TID, 0)],
	pidsRemove: [pidOf(OWNER_TID, 0)],
	dpidsAdd: [],
	dpidsRemove: [],
	tradingPartnerTid: PARTNER_TID,
	...overrides,
});

describe("calculator plumbing", () => {
	test(
		"no traits, neutral traits and absent traits give identical dv",
		assertNeutralityBattery,
	);

	test("the calculator loads traits once", async () => {
		// The staff context is memoized for the whole league, so its one read is not the calculator's
		await loadStaffContext();
		const spy = vi.spyOn(idb.cache.executives, "getAll");
		const calculator = new ValueChangeCalculator();
		for (let i = 0; i < EVALUATIONS; i++) {
			await calculator.evaluate(trade());
		}
		assert.strictEqual(spy.mock.calls.length, 1);
	});

	test("an injected context wins over the loader", async () => {
		const spy = vi.spyOn(idb.cache.executives, "getAll");
		const forTeam = vi.fn<TraitContext["forTeam"]>(() => undefined);
		const traits = { forTeam, pickInitiator: () => 0 };
		const calculator = new ValueChangeCalculator({ traits });
		await calculator.evaluate(trade());
		assert.strictEqual(spy.mock.calls.length, 0);
		assert.isAbove(forTeam.mock.calls.length, 0);
	});

	test("draftedByGm is asked about outgoing players of a team with traits only", async () => {
		const draftedByGm = vi.fn(() => false);
		const traits: TraitContext = {
			forTeam: (tid) =>
				tid === OWNER_TID ? { ...teamTraitsOf(), draftedByGm } : undefined,
			pickInitiator: () => 0,
		};
		const calculator = new ValueChangeCalculator({ traits });
		const outgoing = (await idb.cache.players.get(pidOf(OWNER_TID, 0)))!;
		await calculator.evaluate(trade());
		assert.deepStrictEqual(draftedByGm.mock.calls, [[outgoing.draft]]);
		draftedByGm.mockClear();
		await calculator.evaluate(
			trade({
				tid: PARTNER_TID,
				pidsAdd: [],
				pidsRemove: [pidOf(PARTNER_TID, 0)],
				tradingPartnerTid: OWNER_TID,
			}),
		);
		assert.strictEqual(draftedByGm.mock.calls.length, 0);
	});
});

const AGES = Array.from({ length: 14 }, (_, i) => 18 + i);

// Copied by hand from the age tables in sumValues before they were extracted
const GOLDEN_REBUILDING: Record<number, number> = {
	18: 1.075,
	19: 1.075,
	20: 1.05,
	21: 1.0375,
	22: 1.025,
	23: 1.0125,
	24: 1,
	25: 1,
	26: 1,
	27: 0.975,
	28: 0.95,
	29: 0.9,
	30: 0.9,
	31: 0.9,
};
const GOLDEN_CONTENDING: Record<number, number> = {
	18: 0.8,
	19: 0.8,
	20: 0.825,
	21: 0.85,
	22: 0.875,
	23: 0.925,
	24: 0.95,
	25: 1,
	26: 1,
	27: 1,
	28: 1,
	29: 1,
	30: 1,
	31: 1,
};
const FUTURE_PICK_REBUILDING = 1.1;
const FUTURE_PICK_CONTENDING = 0.825;
const WIN_NOW_WEIGHT = 1.5;
const EPSILON = 1e-12;

const same = (a: number, b: number) => Object.is(a, b);

describe("strategy factor", () => {
	test("golden table at weight 1", () => {
		for (const age of AGES) {
			assert.isTrue(
				same(
					getStrategyFactor("rebuilding", { age }, false, 1),
					GOLDEN_REBUILDING[age]!,
				),
			);
			assert.isTrue(
				same(
					getStrategyFactor("contending", { age }, false, 1),
					GOLDEN_CONTENDING[age]!,
				),
			);
			assert.isTrue(
				same(
					getStrategyFactor("rebuilding", { age }, true, 1),
					FUTURE_PICK_REBUILDING,
				),
			);
			assert.isTrue(
				same(
					getStrategyFactor("contending", { age }, true, 1),
					FUTURE_PICK_CONTENDING,
				),
			);
			assert.strictEqual(getStrategyFactor("other", { age }, true, 1), 1);
		}
	});

	test("contending raises, rebuilding lowers", () => {
		assert.closeTo(
			getStrategyFactor("contending", { age: 20 }, false, WIN_NOW_WEIGHT),
			0.825 ** WIN_NOW_WEIGHT,
			EPSILON,
		);
		assert.closeTo(
			getStrategyFactor("rebuilding", { age: 30 }, true, WIN_NOW_WEIGHT),
			FUTURE_PICK_REBUILDING ** (1 / WIN_NOW_WEIGHT),
			EPSILON,
		);
	});
});

describe("contracts factor", () => {
	test("scales the base constants", () => {
		assert.isTrue(same(getContractsFactor("rebuilding", 1), 2));
		assert.isTrue(same(getContractsFactor("contending", 1), 0.5));
		assert.closeTo(getContractsFactor("rebuilding", 1.3), 2.6, EPSILON);
		assert.closeTo(getContractsFactor("contending", 1.3), 0.65, EPSILON);
		assert.closeTo(getContractsFactor("rebuilding", 0.7), 1.4, EPSILON);
		assert.closeTo(getContractsFactor("contending", 0.7), 0.35, EPSILON);
	});
});

const withKnobs = (
	overrides: Parameters<typeof withTraits>[0],
	draftedByGm = () => false,
): TraitContext => ({
	forTeam: (tid) =>
		tid === OWNER_TID
			? { ...teamTraitsOf(withTraits(overrides)), draftedByGm }
			: undefined,
	pickInitiator: () => 0,
});

const setStrategy = async (
	tid: number,
	strategy: "contending" | "rebuilding",
) => {
	const t = (await idb.cache.teams.get(tid))!;
	await idb.cache.teams.put({ ...t, strategy });
};

const OVERPAID_PID = pidOf(PARTNER_TID, 1);

const OVERPAID_YEARS = 3;

const makeOverpaid = async () => {
	const p = (await idb.cache.players.get(OVERPAID_PID))!;
	const contract = {
		...p.contracts.at(-1)!,
		start: g.get("season"),
		amounts: Array.from({ length: OVERPAID_YEARS }, () => g.get("maxContract")),
	};
	await idb.cache.players.put({ ...p, contracts: [contract] });
};

const MAX_YOUNG_AGE = 23;

const getYoungStarPid = async () => {
	const season = g.get("season");
	const roster = await idb.cache.players.indexGetAll(
		"playersByTid",
		PARTNER_TID,
	);
	const young = roster.filter((p) => season - p.born.year <= MAX_YOUNG_AGE);
	return young.reduce((best, p) => (p.value > best.value ? p : best)).pid;
};

describe("strategy weight and cap discipline in dv", () => {
	test("the battery still passes", assertNeutralityBattery);

	test("cap discipline moves dv in the intended direction", async () => {
		await makeOverpaid();
		await setStrategy(OWNER_TID, "contending");
		const dvAt = (capDiscipline: number) => {
			const calculator = new ValueChangeCalculator({
				traits: withKnobs({ capDiscipline }),
			});
			return calculator.evaluate(
				trade({ pidsAdd: [OVERPAID_PID], pidsRemove: [] }),
			);
		};
		const disciplined = await dvAt(1);
		const lax = await dvAt(0);
		assert.isBelow(disciplined, lax);
	});

	test("win-now sharpens the contending discount on a young player", async () => {
		await setStrategy(OWNER_TID, "contending");
		local.playerOvrMean = LOW_MEAN;
		const dvAt = async (winNow: number) => {
			const calculator = new ValueChangeCalculator({
				traits: withKnobs({ winNow }),
			});
			return calculator.evaluate(
				trade({ pidsAdd: [await getYoungStarPid()], pidsRemove: [] }),
			);
		};
		const sharp = await dvAt(1);
		const lax = await dvAt(0);
		local.playerOvrMean = MEAN;
		assert.isBelow(sharp, lax);
	});
});

const PICK_MAX = 1.25;
const PICK_MIN = 0.8;
const POSITIONAL_MAX = 1.1;
const ENDOWMENT_MAX = 1.08;
const ENDOWMENT_MIN = 0.94;
const HIGH_MEAN = 90;
const RATIO_EPSILON = 1e-9;
const QB_PID = pidOf(PARTNER_TID, 3);
const WR_PID = pidOf(PARTNER_TID, 4);
const OWN_QB_PID = pidOf(OWNER_TID, 3);
const OWN_PID = pidOf(OWNER_TID, 5);
const FIRST_ROUND_INDEX = 0;
const PICK_TID = 1;

const setPos = async (pid: number, pos: string) => {
	const p = (await idb.cache.players.get(pid))!;
	last(p.ratings).pos = pos;
	await idb.cache.players.put(p);
};

const dvWith = (
	overrides: Parameters<typeof withTraits>[0],
	toTrade: Trade,
	draftedByGm = () => false,
) =>
	new ValueChangeCalculator({
		traits: withKnobs(overrides, draftedByGm),
	}).evaluate(toTrade);

const withMean = async <T>(mean: number, run: () => Promise<T>) => {
	local.playerOvrMean = mean;
	try {
		return await run();
	} finally {
		local.playerOvrMean = MEAN;
	}
};

const addOnly = (pid: number) => trade({ pidsAdd: [pid], pidsRemove: [] });
const removeOnly = (pid: number) => trade({ pidsAdd: [], pidsRemove: [pid] });
const pickTrade = (side: "add" | "remove"): Trade => {
	const dpid = dpidsByTid[PICK_TID]![FIRST_ROUND_INDEX]!;
	return trade({
		pidsAdd: [],
		pidsRemove: [],
		dpidsAdd: side === "add" ? [dpid] : [],
		dpidsRemove: side === "remove" ? [dpid] : [],
	});
};

describe("pick, positional and endowment multipliers", () => {
	test("pick multiplier scales a pick on both sides", async () => {
		for (const side of ["add", "remove"] as const) {
			const base = await dvWith({}, pickTrade(side));
			assert.notStrictEqual(base, 0);
			const high = await dvWith({ pickValue: 1 }, pickTrade(side));
			const low = await dvWith({ pickValue: 0 }, pickTrade(side));
			assert.closeTo(high / base, PICK_MAX, RATIO_EPSILON);
			assert.closeTo(low / base, PICK_MIN, RATIO_EPSILON);
		}
	});

	test("positional multiplier applies to incoming players only", async () => {
		await setPos(QB_PID, "QB");
		await setPos(WR_PID, "WR");
		await setPos(OWN_QB_PID, "QB");
		await withMean(LOW_MEAN, async () => {
			const base = await dvWith({}, addOnly(QB_PID));
			assert.isAbove(base, 0);
			const lean = await dvWith(
				{ positional: { ...NEUTRAL_TRAITS.positional, QB: 1 } },
				addOnly(QB_PID),
			);
			assert.closeTo(lean / base, POSITIONAL_MAX, RATIO_EPSILON);
			const baseOut = await dvWith({}, removeOnly(OWN_QB_PID));
			const leanOut = await dvWith(
				{ positional: { ...NEUTRAL_TRAITS.positional, QB: 1 } },
				removeOnly(OWN_QB_PID),
			);
			assert.isTrue(same(leanOut, baseOut));
			const baseWr = await dvWith({}, addOnly(WR_PID));
			const leanWr = await dvWith(
				{ positional: { ...NEUTRAL_TRAITS.positional, QB: 1 } },
				addOnly(WR_PID),
			);
			assert.isTrue(same(leanWr, baseWr));
		});
	});

	test("endowment scales outgoing own players", async () => {
		await withMean(LOW_MEAN, async () => {
			const base = await dvWith({}, removeOnly(OWN_PID));
			assert.isBelow(base, 0);
			const draftedByGm = () => true;
			const cases = [
				[1, ENDOWMENT_MAX],
				[0, ENDOWMENT_MIN],
			] as const;
			for (const [endowment, expected] of cases) {
				const plain = await dvWith({ endowment }, removeOnly(OWN_PID));
				const drafted = await dvWith(
					{ endowment },
					removeOnly(OWN_PID),
					draftedByGm,
				);
				assert.closeTo(plain / base, expected, RATIO_EPSILON);
				assert.closeTo(drafted / base, expected ** 2, RATIO_EPSILON);
			}
		});
	});

	test("never multiplies a non-positive contribution", async () => {
		await withMean(HIGH_MEAN, async () => {
			const everything = withTraits({
				pickValue: 1,
				endowment: 1,
				positional: { ...NEUTRAL_TRAITS.positional, QB: 1, SKILL: 1 },
			});
			for (const toTrade of [addOnly(QB_PID), removeOnly(OWN_QB_PID)]) {
				const base = await dvWith({}, toTrade);
				assert.isTrue(Math.abs(base) > 0);
				const high = await dvWith(everything, toTrade, () => true);
				assert.isTrue(same(high, base));
			}
		});
	});

	test("incoming drafted players are not endowed", async () => {
		await withMean(LOW_MEAN, async () => {
			const base = await dvWith({}, addOnly(QB_PID));
			const endowed = await dvWith(
				{ endowment: 1 },
				addOnly(QB_PID),
				() => true,
			);
			assert.isTrue(same(endowed, base));
		});
	});

	test("getPickValues is untouched", async () => {
		const spy = vi.spyOn(pickValues, "default");
		const curves = [];
		for (const mode of ["off", "neutral", "drawn"] as const) {
			setTraitMode(mode);
			await new ValueChangeCalculator().evaluate(trade());
			curves.push(await spy.mock.results.at(-1)!.value);
		}
		assert.strictEqual(spy.mock.calls.length, curves.length);
		assert.deepStrictEqual(curves[1], curves[0]);
		assert.deepStrictEqual(curves[2], curves[0]);
	});

	test("the battery still passes", assertNeutralityBattery);
});

// The lowest level the scouting budget can have, like BLIND_LEVEL in the scouting market test
const MIN_LEVEL = 1;
const TOLERANT_AVERSION = 0.1;
const AVERSE_AVERSION = 0.4;
const EXPLICIT_AVERSION = 0.5;

describe("risk tolerance", () => {
	const dvAtTolerance = (riskTolerance: number, quick = false) =>
		new ValueChangeCalculator({
			quick,
			traits: withKnobs({ riskTolerance }),
		}).evaluate(addOnly(QB_PID));

	const dvAtAversion = (riskAversion: number) =>
		new ValueChangeCalculator({
			riskAversion,
			traits: EMPTY_TRAIT_CONTEXT,
		}).evaluate(addOnly(QB_PID));

	const blindScouting = async (run: () => Promise<void>) => {
		setScoutingLevels({ [OWNER_TID]: MIN_LEVEL });
		try {
			await withMean(LOW_MEAN, run);
		} finally {
			setScoutingLevels({ [OWNER_TID]: DEFAULT_LEVEL });
		}
	};

	test("a risk tolerant GM discounts uncertain players less", async () => {
		await blindScouting(async () => {
			const p = (await idb.cache.players.get(QB_PID))!;
			const sd = getTeamEstimate(OWNER_TID, p, last(p.ratings), {
				ovrs: false,
			}).ovrSd!;
			assert.isBelow(getRiskDiscount(sd, AVERSE_AVERSION), MAX_RISK_DISCOUNT);
			assert.isAbove(sd, 0);
			const tolerant = await dvAtTolerance(1);
			const middle = await dvAtTolerance(0.5);
			const averse = await dvAtTolerance(0);
			assert.isAbove(tolerant, middle);
			assert.isAbove(middle, averse);
			assert.closeTo(
				tolerant,
				await dvAtAversion(TOLERANT_AVERSION),
				RATIO_EPSILON,
			);
			assert.closeTo(
				averse,
				await dvAtAversion(AVERSE_AVERSION),
				RATIO_EPSILON,
			);
		});
	});

	test("a quick calculator has no risk discount whatever the trait", async () => {
		await blindScouting(async () => {
			const base = await dvAtTolerance(0.5, true);
			assert.isTrue(same(await dvAtTolerance(0, true), base));
			assert.isTrue(same(await dvAtTolerance(1, true), base));
		});
	});

	test("an explicit constructor aversion is scaled, not replaced", async () => {
		await blindScouting(async () => {
			const neutral = await new ValueChangeCalculator({
				riskAversion: EXPLICIT_AVERSION,
				traits: withKnobs({}),
			}).evaluate(addOnly(QB_PID));
			assert.isTrue(same(neutral, await dvAtAversion(EXPLICIT_AVERSION)));
		});
	});

	test("the battery still passes", assertNeutralityBattery);
});
