import "fake-indexeddb/auto";
import { afterEach, assert, beforeEach, describe, test, vi } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { ExecutiveTraits } from "../../../../common/executiveTypes.ts";
import { choice } from "../../../../common/random.ts";
import {
	coordinatorsOf,
	makeCoach,
	makeGm,
	makeOwner,
	withTraits,
} from "../../../../test/gmFixtures.ts";
import { resetCache, resetG } from "../../../../test/helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { withUrgency } from "../owner/jobSecurity.ts";
import { loadTraitContext } from "./knobs.ts";
import { setTraitMode } from "../kernel/traitMode.ts";
import { resetExecutiveState } from "../hooks/resetExecutiveState.ts";
import {
	ACTIVITY_SHARPNESS,
	NEUTRAL_TRAITS,
	traitsToKnobs,
} from "../kernel/traits.ts";

const TID = 3;
const OTHER_TID = 4;
const THIRD_TID = 5;
const AI_TIDS = [TID, OTHER_TID, THIRD_TID];
const HANDOVER = { season: 2020, phase: PHASE.DRAFT };
const MOCKED_DRAW = 0.42;
const SWEEP_DRAWS = 200;
const ATTEMPT_PICKS = 20000;
const LEAGUE_SIZE = 32;
const RATIO_TOLERANCE = 0.1;
const LOG_EPSILON = 1e-9;

const winNowTraits = (winNow: number) => withTraits({ winNow });

const setMark = (season: number, phase: Phase) => {
	g.setWithoutSavingToDB("season", season);
	g.setWithoutSavingToDB("phase", phase);
};

beforeEach(async () => {
	resetG();
	resetExecutiveState();
	await resetCache({});
});

afterEach(() => {
	setTraitMode("drawn");
	vi.restoreAllMocks();
});

describe("loadTraitContext", () => {
	test("no executives gives the empty context", async () => {
		const traits = await loadTraitContext();
		assert.isUndefined(traits.forTeam(TID));
		vi.spyOn(Math, "random").mockReturnValue(MOCKED_DRAW);
		assert.strictEqual(traits.pickInitiator(AI_TIDS), choice(AI_TIDS));
	});

	test("an unreadable store gives the empty context and logs", async () => {
		const logged = vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(idb.cache.executives, "getAll").mockRejectedValue(
			new Error("down"),
		);
		const traits = await loadTraitContext();
		assert.isUndefined(traits.forTeam(TID));
		assert.strictEqual(logged.mock.calls.length, 1);
	});

	test("reads the GM in charge at the mark", async () => {
		const first = makeGm({
			eid: 1,
			tid: TID,
			traits: winNowTraits(0.9),
			tenures: [{ tid: TID, start: { season: 2000, phase: 0 }, end: HANDOVER }],
		});
		const second = makeGm({
			eid: 2,
			tid: TID,
			traits: winNowTraits(0.1),
			tenures: [{ tid: TID, start: HANDOVER }],
		});
		await resetCache({ executives: [first, second] });
		const winNowAt = async (season: number, phase: Phase) => {
			setMark(season, phase);
			const traits = await loadTraitContext();
			return traits.forTeam(TID)?.knobs;
		};
		assert.deepStrictEqual(
			await winNowAt(2019, PHASE.REGULAR_SEASON),
			traitsToKnobs(first.traits),
		);
		assert.deepStrictEqual(
			await winNowAt(2021, PHASE.REGULAR_SEASON),
			traitsToKnobs(second.traits),
		);
		assert.deepStrictEqual(
			await winNowAt(HANDOVER.season, HANDOVER.phase),
			traitsToKnobs(second.traits),
		);
	});

	test("a team without a GM at the mark has no traits", async () => {
		const gone = makeGm({
			eid: 1,
			tid: TID,
			tenures: [{ tid: TID, start: { season: 2000, phase: 0 }, end: HANDOVER }],
		});
		await resetCache({ executives: [gone] });
		setMark(2022, PHASE.REGULAR_SEASON);
		const traits = await loadTraitContext();
		assert.isUndefined(traits.forTeam(TID));
		assert.isUndefined(traits.forTeam(g.get("userTid")));
	});

	test("neutral mode returns neutral knobs for every GM, off mode returns none", async () => {
		const gm = makeGm({ eid: 1, tid: TID, traits: winNowTraits(0.9) });
		await resetCache({ executives: [gm] });
		setTraitMode("neutral");
		const neutral = await loadTraitContext();
		assert.deepStrictEqual(
			neutral.forTeam(TID)?.knobs,
			traitsToKnobs(NEUTRAL_TRAITS),
		);
		setTraitMode("off");
		const off = await loadTraitContext();
		assert.isUndefined(off.forTeam(TID));
	});

	test("draftedByGm crosses p.draft with tenure", async () => {
		const gm = makeGm({
			eid: 1,
			tid: TID,
			tenures: [
				{
					tid: TID,
					start: { season: 2019, phase: PHASE.DRAFT },
					end: { season: 2021, phase: PHASE.DRAFT },
				},
			],
		});
		const later = makeGm({
			eid: 2,
			tid: TID,
			tenures: [{ tid: TID, start: { season: 2021, phase: PHASE.DRAFT } }],
		});
		await resetCache({ executives: [gm, later] });
		setMark(2020, PHASE.REGULAR_SEASON);
		const first = (await loadTraitContext()).forTeam(TID)!;
		assert.isTrue(first.draftedByGm({ tid: TID, year: 2020 }));
		assert.isFalse(first.draftedByGm({ tid: OTHER_TID, year: 2020 }));
		assert.isFalse(first.draftedByGm({ tid: TID, year: 2021 }));
		setMark(2022, PHASE.REGULAR_SEASON);
		const second = (await loadTraitContext()).forTeam(TID)!;
		assert.isFalse(second.draftedByGm({ tid: TID, year: 2020 }));
		assert.isTrue(second.draftedByGm({ tid: TID, year: 2021 }));
	});
});

describe("hot seat", () => {
	const START = { season: 2000, phase: PHASE.PRESEASON };
	const hotGm = (pressure: number) =>
		makeGm({
			eid: 1,
			tid: TID,
			tenures: [{ tid: TID, start: START, pressure }],
		});
	const knobsWith = async (pressure: number) => {
		await resetCache({ executives: [hotGm(pressure)] });
		return (await loadTraitContext()).forTeam(TID)?.knobs;
	};

	test("a GM under pressure plays for now, by as much as the pressure", async () => {
		setMark(2020, PHASE.REGULAR_SEASON);
		const calm = await knobsWith(0);
		const warm = await knobsWith(0.5);
		const hot = await knobsWith(1);
		assert.deepStrictEqual(calm, traitsToKnobs(NEUTRAL_TRAITS));
		assert.deepStrictEqual(hot, traitsToKnobs(withUrgency(NEUTRAL_TRAITS, 1)));
		assert.isBelow(hot!.strategyThreshold, warm!.strategyThreshold);
		assert.isBelow(warm!.strategyThreshold, calm!.strategyThreshold);
		assert.isAbove(hot!.strategyWeight, calm!.strategyWeight);
	});

	test("the neutral league ignores the hot seat", async () => {
		setMark(2020, PHASE.REGULAR_SEASON);
		setTraitMode("neutral");
		assert.deepStrictEqual(await knobsWith(1), traitsToKnobs(NEUTRAL_TRAITS));
	});
});

describe("pickInitiator", () => {
	const hire = async (activities: number[]) => {
		const gms = activities.map((activity, i) =>
			makeGm({
				eid: i + 1,
				tid: AI_TIDS[i]!,
				traits: withTraits({ activity }),
			}),
		);
		await resetCache({ executives: gms });
		return loadTraitContext();
	};

	test("all weights 1 takes the unweighted path", async () => {
		const traits = await hire([0.5, 0.5, 0.5]);
		for (let i = 0; i < SWEEP_DRAWS; i++) {
			const draw = i / SWEEP_DRAWS;
			vi.spyOn(Math, "random").mockReturnValue(draw);
			const picked = traits.pickInitiator(AI_TIDS);
			assert.strictEqual(picked, AI_TIDS[Math.floor(draw * AI_TIDS.length)]);
		}
	});

	test("weights move the pick", async () => {
		const traits = await hire([1, 0, 0.5]);
		vi.spyOn(Math, "random").mockReturnValue(MOCKED_DRAW);
		assert.strictEqual(
			traits.pickInitiator(AI_TIDS),
			choice(AI_TIDS, [1.5 ** 3, 0.5 ** 3, 1]),
		);
		assert.strictEqual(traits.pickInitiator(AI_TIDS), TID);
	});

	test("never consumes Math.random outside pickInitiator", async () => {
		const spy = vi.spyOn(Math, "random").mockReturnValue(MOCKED_DRAW);
		const weighted = await hire([1, 0, 0.5]);
		weighted.forTeam(TID);
		assert.strictEqual(spy.mock.calls.length, 0);
		weighted.pickInitiator(AI_TIDS);
		assert.strictEqual(spy.mock.calls.length, 1);
		const flat = await hire([0.5, 0.5, 0.5]);
		flat.pickInitiator(AI_TIDS);
		assert.strictEqual(spy.mock.calls.length, 2);
	});
});

describe("tradeAttemptWeight", () => {
	const hire = async (activities: number[]) => {
		const gms = activities.map((activity, i) =>
			makeGm({
				eid: i + 1,
				tid: AI_TIDS[i]!,
				traits: withTraits({ activity }),
			}),
		);
		await resetCache({ executives: gms });
		return loadTraitContext();
	};

	test("a sharper weight biases the initiator more", async () => {
		const traits = await hire([1, 0, 0.5]);
		const counts = new Map<number, number>();
		for (let i = 0; i < ATTEMPT_PICKS; i++) {
			vi.spyOn(Math, "random").mockReturnValue((i + 0.5) / ATTEMPT_PICKS);
			const picked = traits.pickInitiator(AI_TIDS);
			counts.set(picked, (counts.get(picked) ?? 0) + 1);
		}
		const expected = (1.5 / 0.5) ** ACTIVITY_SHARPNESS;
		const ratio = counts.get(TID)! / counts.get(OTHER_TID)!;
		assert.closeTo(ratio / expected, 1, RATIO_TOLERANCE);
	});
});

describe("extreme trait mode", () => {
	const uniform = (value: number): ExecutiveTraits => ({
		...NEUTRAL_TRAITS,
		winNow: value,
		pickValue: value,
		riskTolerance: value,
		capDiscipline: value,
		activity: value,
		endowment: value,
		candor: value,
		positional: {
			QB: value,
			OL: value,
			DL: value,
			LB: value,
			DB: value,
			SKILL: value,
			ST: value,
		},
	});

	const hireLeague = async () => {
		const gms = Array.from({ length: LEAGUE_SIZE }, (_, tid) =>
			makeGm({ eid: tid + 1, tid, traits: withTraits({ winNow: 0.3 }) }),
		);
		await resetCache({ executives: gms });
		setTraitMode("extreme");
		return loadTraitContext();
	};

	test("alternates by tid", async () => {
		const traits = await hireLeague();
		const high = traitsToKnobs(uniform(1));
		const low = traitsToKnobs(uniform(0));
		for (const tid of [0, 2, 30]) {
			assert.deepStrictEqual(traits.forTeam(tid)?.knobs, high);
		}
		for (const tid of [1, 3, 31]) {
			assert.deepStrictEqual(traits.forTeam(tid)?.knobs, low);
		}
	});

	test("the league mean of the positional multiplier is 1 in log space", async () => {
		const traits = await hireLeague();
		let logSum = 0;
		for (let tid = 0; tid < LEAGUE_SIZE; tid++) {
			logSum += Math.log(traits.forTeam(tid)!.knobs.positionalMultiplier.QB);
		}
		assert.closeTo(logSum / LEAGUE_SIZE, 0, LOG_EPSILON);
	});
});

describe("owners and coaches", () => {
	const ambitiousOwner = {
		...makeOwner(10, TID),
		traits: { ...makeOwner(10, TID).traits, ambition: 0.9, frugality: 0.9 },
	};
	const airRaidCoach = {
		...makeCoach(20, TID),
		scheme: { offense: "airRaid", defense: "nickel" },
	} as const;

	const knobsWith = async (people: Parameters<typeof resetCache>[0]) => {
		resetExecutiveState();
		await resetCache({
			executives: [makeGm({ eid: 1, tid: TID }), ...(people.executives ?? [])],
		});
		setMark(2020, PHASE.REGULAR_SEASON);
		return (await loadTraitContext()).forTeam(TID)?.knobs;
	};

	test("a norm owner leaves the GM's knobs exactly as they were", async () => {
		const knobs = await knobsWith({ executives: [makeOwner(10, TID)] });
		assert.deepStrictEqual(knobs, traitsToKnobs(NEUTRAL_TRAITS));
	});

	test("an ambitious owner pushes the GM to win now and a frugal one to hold the cap", async () => {
		const knobs = await knobsWith({ executives: [ambitiousOwner] });
		const base = traitsToKnobs(NEUTRAL_TRAITS);
		assert.isBelow(knobs!.strategyThreshold, base.strategyThreshold);
		assert.isAbove(knobs!.strategyWeight, base.strategyWeight);
		assert.isAbove(knobs!.contractsFactorScale, base.contractsFactorScale);
	});

	test("a coach's schemes move the positional weights and the weights derived from them", async () => {
		const knobs = await knobsWith({
			executives: [airRaidCoach, ...coordinatorsOf(airRaidCoach)],
		});
		const base = traitsToKnobs(NEUTRAL_TRAITS);
		assert.isAbove(
			knobs!.positionalMultiplier.QB,
			base.positionalMultiplier.QB,
		);
		assert.isAbove(knobs!.draftPositionWeight.QB, base.draftPositionWeight.QB);
		assert.isAbove(knobs!.faPositionWeight.DB, base.faPositionWeight.DB);
		assert.strictEqual(knobs!.strategyThreshold, base.strategyThreshold);
	});

	test("a GM who trusts his coach gives him more of his players", async () => {
		const trusted = {
			...airRaidCoach,
			tenures: [{ ...airRaidCoach.tenures[0]!, rapport: 0.9 }],
		};
		const distrusted = {
			...airRaidCoach,
			tenures: [{ ...airRaidCoach.tenures[0]!, rapport: 0.1 }],
		};
		const high = await knobsWith({
			executives: [trusted, ...coordinatorsOf(trusted)],
		});
		const low = await knobsWith({
			executives: [distrusted, ...coordinatorsOf(distrusted)],
		});
		assert.isAbove(high!.positionalMultiplier.QB, low!.positionalMultiplier.QB);
	});

	test("neutral and extreme leagues ignore owners and coaches", async () => {
		for (const mode of ["neutral", "extreme"] as const) {
			setTraitMode(mode);
			const people = [
				ambitiousOwner,
				airRaidCoach,
				...coordinatorsOf(airRaidCoach),
			];
			const withPeople = await knobsWith({ executives: people });
			const without = await knobsWith({ executives: [] });
			assert.deepStrictEqual(withPeople, without);
		}
	});
});
