import { assert, describe, test } from "vitest";
import { COMPOSITE_WEIGHTS } from "@fne/football";
import { TENDENCY_SD } from "@fne/football/sim";
import { NEUTRAL_COACH_TRAITS } from "../kernel/coachSpec.ts";
import {
	NEUTRAL_DC_TRAITS,
	NEUTRAL_OC_TRAITS,
} from "../kernel/coordinatorSpec.ts";
import {
	BLITZ_LEAN_PER_BLITZ_RATE,
	COACH_SKILL_SCALE,
	DEFENSE_OWNERS,
	NEUTRAL_GAME_EFFECTS,
	OFFENSE_OWNERS,
	PENALTY_SPREAD_PER_SD,
	SCHEME_STRENGTH_TILT,
	SCHEME_WEAKNESS_TILT,
	coachGameEffects,
	compositeFactorList,
	defenseLean,
	fourthDownTendency,
	penaltyFactor,
	scaleOvrs,
	skillFactor,
	type StaffTraits,
} from "./effects.ts";
import {
	DEFENSE_CALL_LEAN,
	DEFENSE_SCHEMES,
	OFFENSE_PASS_LEAN,
} from "../kernel/coachSpec.ts";

const SD = 0.15;
const OVRS = { QB: 70, RB: 60, OL: 65, DL: 72, S: 50, K: 80, P: 55, KR: 40 };
const SCHEME = { offense: "airRaid", defense: "nickel" } as const;
const EPSILON = 1e-12;
const OFFENSE_COMPOSITES = Object.keys(OFFENSE_OWNERS);
const DEFENSE_COMPOSITES = Object.keys(DEFENSE_OWNERS);

type Overrides = {
	hc?: Partial<StaffTraits["coachTraits"]>;
	oc?: Partial<StaffTraits["ocTraits"]>;
	dc?: Partial<StaffTraits["dcTraits"]>;
};

const staff = ({ hc, oc, dc }: Overrides = {}): StaffTraits => ({
	coachTraits: { ...NEUTRAL_COACH_TRAITS, ...hc },
	ocTraits: { ...NEUTRAL_OC_TRAITS, ...oc },
	dcTraits: { ...NEUTRAL_DC_TRAITS, ...dc },
});

const offense = (level: number) =>
	staff({ oc: { passingKnowledge: level, rushingKnowledge: level } });

const defense = (level: number) =>
	staff({
		dc: {
			passRushKnowledge: level,
			coverageKnowledge: level,
			runDefenseKnowledge: level,
		},
	});

describe("neutral", () => {
	test("average traits and no scheme change nothing", () => {
		const effects = coachGameEffects(staff(), undefined);
		assert.strictEqual(effects, NEUTRAL_GAME_EFFECTS);
		assert.strictEqual(scaleOvrs(OVRS, effects), OVRS);
		assert.isTrue(
			compositeFactorList(effects, Object.keys(COMPOSITE_WEIGHTS)).every(
				(f) => f === 1,
			),
		);
	});

	test("an average coach with a scheme leaves composites and ovrs exactly as rated", () => {
		const effects = coachGameEffects(staff(), SCHEME);
		assert.strictEqual(scaleOvrs(OVRS, effects), OVRS);
		const factors = OFFENSE_COMPOSITES.map((key) => effects.composites![key]);
		assert.isTrue(factors.every((f) => f === 1));
	});
});

describe("skills", () => {
	test("one standard deviation is one percent", () => {
		assert.closeTo(skillFactor(0.5 + SD), 1 + COACH_SKILL_SCALE, EPSILON);
		assert.closeTo(skillFactor(0.5 - SD), 1 - COACH_SKILL_SCALE, EPSILON);
	});

	test("the coordinator's knowledge lifts offensive composites and ovrs only", () => {
		const effects = coachGameEffects(offense(0.5 + SD), undefined);
		for (const key of OFFENSE_COMPOSITES) {
			assert.closeTo(effects.composites![key]!, 1.01, EPSILON, key);
		}
		for (const key of DEFENSE_COMPOSITES) {
			assert.strictEqual(effects.composites![key], 1, key);
		}
		const scaled = scaleOvrs(OVRS, effects);
		assert.closeTo(scaled.QB, 70.7, EPSILON);
		assert.closeTo(scaled.OL, 65.65, EPSILON);
		assert.strictEqual(scaled.DL, OVRS.DL);
		assert.strictEqual(scaled.K, OVRS.K);
		assert.strictEqual(scaled.P, OVRS.P);
		assert.strictEqual(scaled.KR, OVRS.KR);
	});

	test("the coordinator's knowledge lifts defensive composites and ovrs only", () => {
		const effects = coachGameEffects(defense(0.5 - 2 * SD), undefined);
		for (const key of DEFENSE_COMPOSITES) {
			assert.closeTo(effects.composites![key]!, 0.98, EPSILON, key);
		}
		const scaled = scaleOvrs(OVRS, effects);
		assert.closeTo(scaled.DL, 72 * 0.98, EPSILON);
		assert.closeTo(scaled.S, 50 * 0.98, EPSILON);
		assert.strictEqual(scaled.QB, OVRS.QB);
	});

	test("each knowledge reaches the composites it owns", () => {
		const effects = coachGameEffects(
			staff({
				oc: { passingKnowledge: 0.5 + 2 * SD },
				dc: { coverageKnowledge: 0.5 + SD },
			}),
			undefined,
		);
		const composites = effects.composites!;
		assert.closeTo(composites.passingDeep!, 1.02, EPSILON);
		assert.strictEqual(composites.rushing, 1);
		assert.closeTo(composites.ballSecurity!, 1.01, EPSILON);
		assert.closeTo(composites.passCoverage!, 1.01, EPSILON);
		assert.strictEqual(composites.passRushing, 1);
		assert.strictEqual(composites.tackling, 1);
		assert.closeTo(effects.offenseOvr, 1.01, EPSILON);
		assert.closeTo(effects.defenseOvr, 1 + 0.01 / 3, EPSILON);
	});

	test("knowledge that averages out still moves its own composites", () => {
		const effects = coachGameEffects(
			staff({
				oc: { passingKnowledge: 0.5 + SD, rushingKnowledge: 0.5 - SD },
			}),
			undefined,
		);
		assert.notStrictEqual(effects, NEUTRAL_GAME_EFFECTS);
		assert.closeTo(effects.composites!.rushing!, 0.99, EPSILON);
	});

	test("the head coach's own offense and defense move nothing", () => {
		const effects = coachGameEffects(
			staff({ hc: { offense: 0.9, defense: 0.1 } }),
			undefined,
		);
		assert.strictEqual(effects, NEUTRAL_GAME_EFFECTS);
	});

	test("every composite is offense, defense or deliberately left as rated", () => {
		const left = new Set([
			"athleticism",
			"speed",
			"endurance",
			"kickingPower",
			"kickingAccuracy",
			"puntingPower",
			"puntingAccuracy",
		]);
		const classified = new Set<string>([
			...OFFENSE_COMPOSITES,
			...DEFENSE_COMPOSITES,
			...left,
		]);
		assert.sameMembers(Object.keys(COMPOSITE_WEIGHTS), [...classified]);
	});

	test("composites untouched by a coach stay out of the table", () => {
		const effects = coachGameEffects(offense(0.9), SCHEME);
		for (const key of ["athleticism", "speed", "endurance", "kickingPower"]) {
			assert.isUndefined(effects.composites![key]);
		}
	});
});

describe("defensive scheme", () => {
	test("tilts sum to zero and favor the scheme's strength", () => {
		for (const defense of DEFENSE_SCHEMES) {
			const effects = coachGameEffects(staff(), {
				offense: "proStyle",
				defense,
			});
			const tilts = ["passRushing", "runStopping", "passCoverage"].map(
				(key) => effects.composites![key]! - 1,
			);
			assert.closeTo(
				tilts.reduce((a, b) => a + b, 0),
				0,
				EPSILON,
				defense,
			);
			assert.sameMembers(
				tilts.map((t) => Math.round(t * 1e6)),
				[
					Math.round(SCHEME_STRENGTH_TILT * 1e6),
					Math.round(SCHEME_WEAKNESS_TILT * 1e6),
					Math.round(SCHEME_WEAKNESS_TILT * 1e6),
				],
			);
		}
	});

	test("tackling is not tilted", () => {
		const effects = coachGameEffects(staff(), SCHEME);
		assert.strictEqual(effects.composites!.tackling, 1);
	});

	test("the tilt multiplies with the coordinator's knowledge", () => {
		const effects = coachGameEffects(defense(0.5 + SD), SCHEME);
		assert.closeTo(effects.composites!.passCoverage!, 1.01 * 1.01, EPSILON);
		assert.closeTo(effects.composites!.runStopping!, 1.01 * 0.995, EPSILON);
	});
});

describe("scheme settings", () => {
	test("pass lean comes from the offense scheme", () => {
		for (const [offense, lean] of Object.entries(OFFENSE_PASS_LEAN)) {
			const effects = coachGameEffects(staff(), {
				offense: offense as keyof typeof OFFENSE_PASS_LEAN,
				defense: "fourThree",
			});
			assert.strictEqual(effects.scheme!.passLean, lean);
		}
	});

	test("an average coach goes for it like an average team", () => {
		assert.strictEqual(fourthDownTendency(0.5), 0);
	});

	test("one standard deviation of aggressiveness is one standard deviation of the team tendency", () => {
		assert.closeTo(fourthDownTendency(0.5 + SD), TENDENCY_SD, EPSILON);
		assert.closeTo(fourthDownTendency(0.5 - SD), -TENDENCY_SD, EPSILON);
	});
});

describe("defensive call lean", () => {
	test("an average coach leans his calls as his defensive scheme does", () => {
		for (const defense of DEFENSE_SCHEMES) {
			const effects = coachGameEffects(staff(), {
				offense: "proStyle",
				defense,
			});
			assert.deepEqual(effects.scheme!.defense, DEFENSE_CALL_LEAN[defense]);
		}
	});

	test("the three schemes lean every call by nothing on average", () => {
		for (const key of ["blitz", "front", "twoHigh"] as const) {
			const total = DEFENSE_SCHEMES.reduce(
				(sum, scheme) => sum + DEFENSE_CALL_LEAN[scheme][key],
				0,
			);
			assert.closeTo(total, 0, EPSILON, key);
		}
	});

	test("one standard deviation of blitz rate sends more blitzes and moves nothing else", () => {
		const average = defenseLean("fourThree", 0.5);
		const aggressive = defenseLean("fourThree", 0.5 + SD);
		assert.closeTo(
			aggressive.blitz - average.blitz,
			BLITZ_LEAN_PER_BLITZ_RATE,
			EPSILON,
		);
		assert.strictEqual(aggressive.front, average.front);
		assert.strictEqual(aggressive.twoHigh, average.twoHigh);
	});

	test("the coordinator calls the blitz and the head coach calls fourth down", () => {
		const { scheme } = coachGameEffects(
			staff({
				hc: { aggressiveness: 0.5 + SD },
				dc: { blitzRate: 0.5 - SD },
			}),
			SCHEME,
		);
		assert.closeTo(scheme!.fourthDown, TENDENCY_SD, EPSILON);
		assert.closeTo(
			scheme!.defense!.blitz,
			DEFENSE_CALL_LEAN.nickel.blitz - BLITZ_LEAN_PER_BLITZ_RATE,
			EPSILON,
		);
	});
});

describe("game management", () => {
	const managementOf = (gameManagement: number) =>
		coachGameEffects(staff({ hc: { gameManagement } }), SCHEME).scheme!
			.gameManagement!;

	test("an average coach carries none", () => {
		assert.strictEqual(managementOf(0.5), 0);
	});

	test("the scheme carries it in standard deviations", () => {
		assert.closeTo(managementOf(0.5 + SD), 1, EPSILON);
		assert.closeTo(managementOf(0.5 - 2 * SD), -2, EPSILON);
	});
});

describe("discipline", () => {
	test("an average coach leaves the penalty rate exactly as it is", () => {
		assert.strictEqual(penaltyFactor(0.5), 1);
	});

	test("one standard deviation better means this much fewer penalties", () => {
		assert.closeTo(penaltyFactor(0.5 + SD), 1 - PENALTY_SPREAD_PER_SD, EPSILON);
		assert.closeTo(penaltyFactor(0.5 - SD), 1 + PENALTY_SPREAD_PER_SD, EPSILON);
	});
});
