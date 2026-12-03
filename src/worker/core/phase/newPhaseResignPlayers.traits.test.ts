import { makeSeededRandom, last } from "@fne/kernel";
import "fake-indexeddb/auto";
import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
	vi,
} from "vitest";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { ExecutiveTraits } from "../../../common/executiveTypes.ts";
import type { Player } from "../../../common/types/player.ts";
import { makeGm, withTraits } from "../../../test/gmFixtures.ts";
import { resetCache, resetG, saveWorkerState } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { getContractSummaryOrThrow } from "../contract/index.ts";
import { setTraitMode } from "../executive/testing/switches.ts";
import * as cancelAllModule from "../contractNegotiation/cancelAll.ts";
import * as createModule from "../contractNegotiation/create.ts";
import * as genPlayersModule from "../draft/genPlayers.ts";
import * as demandsModule from "../freeAgents/normalizeContractDemands.ts";
import * as setGameAttributesModule from "../league/setGameAttributes.ts";
import * as moodInfoModule from "../player/moodInfo.ts";
import { fillReserveOf } from "../team/clubSituation.ts";
import type { Perception } from "../player/teamPerception.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import newPhaseResignPlayers from "./newPhaseResignPlayers.ts";
import { mean } from "../../../test/harness/stats.ts";
import playerGenerate from "../player/generate.ts";
import teamGenerate from "../team/generate.ts";
import getPayroll from "../team/getPayroll.ts";
import { type TraitMode } from "../executive/testing/internals.ts";
import {
	CAP_RESERVE_MAX,
	NEUTRAL_TRAITS,
} from "../executive/testing/internals.ts";

const SEASON = 2016;
const AI_TID = 1;
const NUM_TEAMS = 4;
const GM_START = 2000;
const DRAFT_YEAR = 2013;
const NEW_EXP = SEASON + 2;
const SALARY_CAP = 200000;
const FILLER_AMOUNT = 1000;
const AMOUNT = 5000;
const SMALL_DV = 0.2;
const GOOD_DV = -1;
const PASS_DRAW = 0.99;
const LOW_ENDOWMENT_DV = -0.1;
const BAD_DV = 5;
const NEAR_CAP_PAYROLL = SALARY_CAP * (1 - CAP_RESERVE_MAX) - AMOUNT / 2;
const OVER_CAP_PAYROLL = 198000;
// The payroll anchor is the only player a team has under contract for next season
const SIGNED_PER_TEAM = 1;
// Of 60 expiring players, how many more a league of happy players keeps than a league of unhappy ones
const WALK_MIN_GAP = 2;
// What a team believes of the kicker it already has under contract, who fills the position
const INCUMBENT_BELIEVED = 50;
// Below the smallest chance that a deal falls through, so an ordinary player always walks on it
const WALK_DRAW = 0.005;
const SKIP_BOUNDARY_DRAW = 0.45;
const YEARS_PLAYERS = 40;
const CAP_YEARS_SHIFT_MEAN = 0.5;
const YEARS_TOLERANCE = 0.2;
const CAP_PLAYERS = 25;
const BIG = 12000;
const BATTERY_SEED = 99;
const BATTERY_PLAYERS = 60;
const POSITIONS = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S"];

let restoreWorkerState = () => {};

beforeAll(() => {
	restoreWorkerState = saveWorkerState();
});

beforeEach(() => {
	resetG();
});

afterEach(() => {
	setTraitMode("drawn");
	vi.restoreAllMocks();
});

afterAll(() => restoreWorkerState());

type Spec = {
	tid: number;
	pos: string;
	amount: number;
	drafted: boolean;
	dv: number;
	exp?: number;
	draftYear?: number;
};

const makePlayer = (spec: Spec, pid: number): Player => {
	const p = playerGenerate(spec.tid, 26, DRAFT_YEAR, true);
	last(p.ratings).pos = spec.pos;
	p.draft = {
		...p.draft,
		tid: spec.drafted ? spec.tid : spec.tid + 1,
		year: spec.draftYear ?? DRAFT_YEAR,
	};
	p.contractDemand = { amount: spec.amount, exp: SEASON };
	return { ...p, pid };
};

// One player who stays signed past the season, so the payroll for next season is known
const payrollAnchor = (tid: number, amount: number, pid: number): Player => {
	const p = makePlayer({ tid, pos: "K", amount, drafted: false, dv: 0 }, pid);
	p.contractDemand = { amount, exp: SEASON + 3 };
	return p;
};

const gmFor = (traits: ExecutiveTraits) =>
	makeGm({
		eid: 1,
		tid: AI_TID,
		traits,
		tenures: [{ tid: AI_TID, start: { season: GM_START, phase: 0 } }],
	});

const setup = async (
	specs: Spec[],
	traits: ExecutiveTraits,
	payroll = FILLER_AMOUNT,
) => {
	resetG();
	// The payroll constants below are tuned to this cap, not to the default
	g.setWithoutSavingToDB("salaryCap", SALARY_CAP);
	g.setWithoutSavingToDB("numTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("numActiveTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("phase", PHASE.AFTER_DRAFT);
	g.setWithoutSavingToDB("godMode", true);
	const players = specs.map((spec, i) => makePlayer(spec, i + 1));
	const anchors = Array.from({ length: NUM_TEAMS }, (_, tid) =>
		payrollAnchor(tid, payroll, specs.length + tid + 1),
	);
	await resetCache({
		players: [...players, ...anchors],
		executives: [gmFor(traits)],
		teams: helpers.getTeamsDefault().slice(0, NUM_TEAMS).map(teamGenerate),
	});
};

// The real function would set what each expiring player asks for, here it is the spec's
const setDemands = (specs: Spec[]) => async () => {
	for (const [i, spec] of specs.entries()) {
		const p = await idb.cache.players.get(i + 1);
		p!.contractDemand = { amount: spec.amount, exp: spec.exp ?? NEW_EXP };
		await idb.cache.players.put(p!);
	}
};

const stubEngine = (specs: Spec[], probWilling = 1) => {
	const dvOf = (pid: number) => specs[pid - 1]!.dv;
	vi.spyOn(demandsModule, "normalizeContractDemands").mockImplementation(
		setDemands(specs),
	);
	vi.spyOn(genPlayersModule, "default").mockResolvedValue(undefined);
	vi.spyOn(setGameAttributesModule, "default").mockResolvedValue(undefined);
	vi.spyOn(cancelAllModule, "default").mockResolvedValue(undefined);
	vi.spyOn(moodInfoModule, "default").mockResolvedValue({
		willing: true,
		probWilling,
	} as Awaited<ReturnType<typeof moodInfoModule.default>>);
	vi.spyOn(ValueChangeCalculator.prototype, "evaluate").mockImplementation(
		(trade) => Promise.resolve(dvOf(trade.pidsRemove[0]!)),
	);
};

type Outcome = { pid: number; tid: number; exp: number; amount: number };

const outcomes = async (): Promise<Outcome[]> => {
	const players = await idb.cache.players.getAll();
	return players
		.filter((p) => p.contractDemand?.exp === NEW_EXP || p.tid >= 0)
		.map((p) => ({ p, summary: getContractSummaryOrThrow(p) }))
		.map(({ p, summary }) => ({
			pid: p.pid,
			tid: p.tid,
			exp: summary.exp,
			amount: summary.amount,
		}))
		.sort((a, b) => a.pid - b.pid);
};

const randomCalls = { count: 0 };

const resign = async ({
	specs,
	traits,
	mode = "drawn",
	payroll,
	random = PASS_DRAW,
	seed,
	afterSetup,
	probWilling,
}: {
	specs: Spec[];
	traits: ExecutiveTraits;
	mode?: TraitMode;
	payroll?: number;
	random?: number;
	seed?: number;
	afterSetup?: () => void | Promise<void>;
	probWilling?: number;
}) => {
	setTraitMode(mode);
	await setup(specs, traits, payroll);
	await afterSetup?.();
	stubEngine(specs, probWilling);
	const spy = vi
		.spyOn(Math, "random")
		.mockImplementation(
			seed === undefined ? () => random : makeSeededRandom(seed),
		);
	await newPhaseResignPlayers({});
	randomCalls.count = spy.mock.calls.length;
	spy.mockRestore();
	const kept = (await outcomes()).filter(
		(o) => o.tid >= 0 && o.pid <= specs.length,
	);
	return { kept, draws: randomCalls.count };
};

const spec = (overrides: Partial<Spec> = {}): Spec => ({
	tid: AI_TID,
	pos: "WR",
	amount: AMOUNT,
	drafted: true,
	dv: GOOD_DV,
	...overrides,
});

const randomSpecs = (rng: () => number): Spec[] =>
	Array.from({ length: BATTERY_PLAYERS }, (_, i) => ({
		tid: 1 + (i % (NUM_TEAMS - 1)),
		pos: POSITIONS[i % POSITIONS.length]!,
		amount: rng() < 0.4 ? g.get("minContract") : AMOUNT * (1 + rng()),
		drafted: rng() < 0.5,
		dv: rng() * 2 - 1,
	}));

describe("re-signing by trait", () => {
	test("neutral and off re-sign the same players with the same contracts and random count", async () => {
		const specs = randomSpecs(makeSeededRandom(BATTERY_SEED));
		const run = (mode: TraitMode) =>
			resign({ specs, traits: NEUTRAL_TRAITS, mode, seed: BATTERY_SEED });
		const off = await run("off");
		const neutral = await run("neutral");
		assert.isAbove(off.kept.length, 0);
		assert.deepStrictEqual(neutral, off);
	});

	test("a team judges its expiring player by its own scouting, not by his true value", async () => {
		const specs = [spec({ pos: "K" })];
		const keptWhen = async (believed: number, trueValue: number) => {
			const afterSetup = async () => {
				const p = await idb.cache.players.get(1);
				await idb.cache.players.put({ ...p!, value: trueValue });
				vi.spyOn(
					ValueChangeCalculator.prototype,
					"getPerception",
				).mockImplementation((_tid, q) =>
					Promise.resolve({
						value: q.pid === 1 ? believed : INCUMBENT_BELIEVED,
					} as Perception),
				);
			};
			const result = await resign({
				specs,
				traits: NEUTRAL_TRAITS,
				afterSetup,
			});
			return result.kept.length;
		};
		assert.strictEqual(await keptWhen(INCUMBENT_BELIEVED + 30, 1), 1);
		assert.strictEqual(await keptWhen(INCUMBENT_BELIEVED - 30, 99), 0);
	});

	test("a team does not let the only player it has at a key position walk", async () => {
		const keptAt = async (pos: string) =>
			(
				await resign({
					specs: [spec({ pos })],
					traits: NEUTRAL_TRAITS,
					random: WALK_DRAW,
				})
			).kept.length;
		assert.strictEqual(await keptAt("WR"), 0);
		assert.strictEqual(await keptAt("P"), 1);
	});

	test("a deal both sides want falls through more often when the player is unhappy", async () => {
		const specs = randomSpecs(makeSeededRandom(BATTERY_SEED)).map((s) => ({
			...s,
			dv: GOOD_DV,
		}));
		const keptAt = async (probWilling: number) =>
			(
				await resign({
					specs,
					traits: NEUTRAL_TRAITS,
					seed: BATTERY_SEED,
					probWilling,
				})
			).kept.length;
		const happy = await keptAt(1);
		const unhappy = await keptAt(0);
		assert.isAbove(happy, unhappy + WALK_MIN_GAP);
	});

	test("slack keeps a draftee who is slightly worse than his contract", async () => {
		const specs = [spec({ dv: SMALL_DV })];
		const keptAt = async (traits: ExecutiveTraits, drafted = true) =>
			(await resign({ specs: [{ ...specs[0]!, drafted }], traits })).kept
				.length;
		assert.strictEqual(await keptAt(NEUTRAL_TRAITS), 0);
		assert.strictEqual(await keptAt(withTraits({ endowment: 1 })), 1);
		assert.strictEqual(await keptAt(withTraits({ endowment: 1 }), false), 0);
	});

	test("a low endowment GM lets a marginal draftee go", async () => {
		const specs = [spec({ dv: LOW_ENDOWMENT_DV })];
		assert.strictEqual(
			(await resign({ specs, traits: NEUTRAL_TRAITS })).kept.length,
			1,
		);
		const cold = await resign({ specs, traits: withTraits({ endowment: 0 }) });
		assert.strictEqual(cold.kept.length, 0);
	});

	test("a disciplined GM refuses a signing that crosses his ceiling", async () => {
		const specs = [spec()];
		const keptAt = async (capDiscipline: number) =>
			(
				await resign({
					specs,
					traits: withTraits({ capDiscipline }),
					payroll: NEAR_CAP_PAYROLL - fillReserveOf(SIGNED_PER_TEAM),
				})
			).kept.length;
		assert.strictEqual(await keptAt(0.5), 1);
		assert.strictEqual(await keptAt(0), 1);
		assert.strictEqual(await keptAt(1), 0);
	});

	test("no trait lets a signing past the cap the neutral GM respects", async () => {
		const specs = [spec()];
		for (const capDiscipline of [0, 0.25, 0.5, 0.75, 1]) {
			const result = await resign({
				specs,
				traits: withTraits({ capDiscipline }),
				payroll: OVER_CAP_PAYROLL,
			});
			assert.strictEqual(result.kept.length, 0);
		}
	});

	test("the skip draw is taken in the same cases whatever the traits", async () => {
		const drawsAt = async (amount: number, traits: ExecutiveTraits) =>
			(await resign({ specs: [spec({ amount })], traits })).draws;
		const minimum = g.get("minContract");
		for (const traits of [
			NEUTRAL_TRAITS,
			withTraits({ endowment: 1 }),
			withTraits({ endowment: 0 }),
		]) {
			const filler = await drawsAt(minimum, traits);
			const regular = await drawsAt(AMOUNT, traits);
			assert.strictEqual(filler, regular + 1);
			assert.strictEqual(regular, await drawsAt(AMOUNT, NEUTRAL_TRAITS));
		}
	});

	test("loyalty lowers the chance a filler draftee is skipped", async () => {
		const specs = [spec({ amount: g.get("minContract") })];
		const keptAt = async (traits: ExecutiveTraits) =>
			(await resign({ specs, traits, random: SKIP_BOUNDARY_DRAW })).kept.length;
		assert.strictEqual(await keptAt(NEUTRAL_TRAITS), 0);
		assert.strictEqual(await keptAt(withTraits({ endowment: 1 })), 1);
	});

	test("years are shifted by risk and cap discipline, and stay in bounds", async () => {
		const specs = Array.from({ length: YEARS_PLAYERS }, () => spec());
		const expsAt = async (traits: ExecutiveTraits) =>
			(await resign({ specs, traits })).kept.map((o) => o.exp);
		const base = await expsAt(NEUTRAL_TRAITS);
		const risky = await expsAt(withTraits({ riskTolerance: 1 }));
		const timid = await expsAt(withTraits({ riskTolerance: 0 }));
		assert.deepStrictEqual(
			risky,
			base.map((exp) => exp + 1),
		);
		assert.deepStrictEqual(
			timid,
			base.map((exp) => exp - 1),
		);
		const frugal = await expsAt(withTraits({ capDiscipline: 1 }));
		const meanShift = mean(frugal.map((exp, i) => exp - base[i]!));
		assert.closeTo(meanShift, -CAP_YEARS_SHIFT_MEAN, YEARS_TOLERANCE);
	});

	test("years never leave the league contract length", async () => {
		const longest = SEASON + 1 + g.get("maxContractLength") - 1;
		const shortest = SEASON + 1 + g.get("minContractLength") - 1;
		const long = await resign({
			specs: [spec({ exp: longest })],
			traits: withTraits({ riskTolerance: 1 }),
		});
		assert.strictEqual(long.kept[0]!.exp, longest);
		const short = await resign({
			specs: [spec({ exp: shortest })],
			traits: withTraits({ riskTolerance: 0 }),
		});
		assert.strictEqual(short.kept[0]!.exp, shortest);
	});

	test("a rookie scale contract keeps its length and its amount", async () => {
		const rookie = spec({ draftYear: SEASON });
		const run = (traits: ExecutiveTraits) =>
			resign({
				specs: [rookie],
				traits,
				afterSetup: () =>
					g.setWithoutSavingToDB("draftPickAutoContract", false),
			});
		const base = await run(NEUTRAL_TRAITS);
		const risky = await run(withTraits({ riskTolerance: 1 }));
		assert.strictEqual(base.kept.length, 1);
		assert.deepStrictEqual(risky.kept, base.kept);
	});

	test("extreme traits never push a payroll past the hard cap", async () => {
		const specs = Array.from({ length: CAP_PLAYERS }, (_, i) =>
			spec({ tid: AI_TID, pos: POSITIONS[i % POSITIONS.length]!, amount: BIG }),
		);
		for (const value of [0, 1]) {
			const traits = withTraits({
				endowment: value,
				capDiscipline: value,
				riskTolerance: value,
			});
			await resign({ specs, traits });
			const payroll = await getPayroll(AI_TID, SEASON + 1);
			assert.isAtMost(payroll, SALARY_CAP);
		}
	});

	test("the user's expiring player negotiates with the user's team", async () => {
		const create = vi.spyOn(createModule, "default");
		await resign({
			specs: [spec()],
			traits: NEUTRAL_TRAITS,
			afterSetup: () => {
				g.setWithoutSavingToDB("userTid", AI_TID);
				g.setWithoutSavingToDB("userTids", [AI_TID]);
			},
		});
		assert.deepStrictEqual(create.mock.calls[0], [1, true, AI_TID]);
	});

	test("a free agent is not counted as kept", async () => {
		const result = await resign({
			specs: [spec({ dv: BAD_DV })],
			traits: NEUTRAL_TRAITS,
		});
		assert.strictEqual(result.kept.length, 0);
		const p = await idb.cache.players.get(1);
		assert.strictEqual(p!.tid, PLAYER.FREE_AGENT);
	});
});
