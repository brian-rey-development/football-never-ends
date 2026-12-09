import { assert, describe, test } from "vitest";
import { NEUTRAL_COACH_TRAITS } from "../kernel/coachSpec.ts";
import {
	NEUTRAL_DC_TRAITS,
	NEUTRAL_OC_TRAITS,
} from "../kernel/coordinatorSpec.ts";
import type { TeamStaff } from "../kernel/staffContext.ts";
import { NEUTRAL_OWNER_TRAITS } from "../kernel/ownerSpec.ts";
import {
	COACH_DEV_SCALE,
	DEVELOPED_RATING_COUNT,
	FOCUS_BOOST,
	FOCUS_RATINGS,
	NEUTRAL_PLAN,
	TRAINING_FOCI,
	aiPlan,
	defaultPlan,
	developmentContext,
	developmentEffect,
	effectivePlan,
	focusCost,
	injuryFactor,
	isTrainingPlan,
	teamDevelopment,
	weakestFocusByTeam,
	type RosterPlayer,
} from "./training.ts";

const SD = 0.15;
const EPSILON = 1e-12;

const staffWith = (scheme: TeamStaff["scheme"]): TeamStaff => ({
	owner: undefined,
	coach: undefined,
	gm: undefined,
	ownerTraits: NEUTRAL_OWNER_TRAITS,
	coachTraits: NEUTRAL_COACH_TRAITS,
	ocTraits: NEUTRAL_OC_TRAITS,
	dcTraits: NEUTRAL_DC_TRAITS,
	scheme,
});

describe("who develops whom", () => {
	const staff = {
		coachTraits: { ...NEUTRAL_COACH_TRAITS, development: 0.5 + SD },
		ocTraits: { ...NEUTRAL_OC_TRAITS, qbDevelopment: 0.5 + 2 * SD },
		dcTraits: { ...NEUTRAL_DC_TRAITS, playerDevelopment: 0.5 - SD },
	};
	const bonusOf = (pos: string) =>
		teamDevelopment(staff, NEUTRAL_PLAN)(pos)?.effectBonus;

	test("quarterbacks learn from the offensive coordinator", () => {
		assert.closeTo(bonusOf("QB")!, 2 * COACH_DEV_SCALE, EPSILON);
	});

	test("the defense learns from the defensive coordinator", () => {
		for (const pos of ["DL", "LB", "CB", "S"]) {
			assert.closeTo(bonusOf(pos)!, -COACH_DEV_SCALE, EPSILON, pos);
		}
	});

	test("everyone else learns from the head coach", () => {
		for (const pos of ["RB", "WR", "TE", "OL", "K", "P"]) {
			assert.closeTo(bonusOf(pos)!, COACH_DEV_SCALE, EPSILON, pos);
		}
	});

	test("an average staff with a neutral plan needs no context", () => {
		const average = teamDevelopment(staffWith(undefined), NEUTRAL_PLAN);
		for (const pos of ["QB", "CB", "WR"]) {
			assert.isUndefined(average(pos), pos);
		}
	});
});

describe("development effect", () => {
	test("an average coach at normal intensity adds nothing and needs no context", () => {
		assert.strictEqual(developmentEffect(0.5, "normal"), 0);
		assert.isUndefined(developmentContext(0.5, NEUTRAL_PLAN));
	});

	test("one standard deviation of skill is the named scale", () => {
		assert.closeTo(
			developmentEffect(0.5 + SD, "normal"),
			COACH_DEV_SCALE,
			EPSILON,
		);
		assert.closeTo(
			developmentEffect(0.5 - SD, "normal"),
			-COACH_DEV_SCALE,
			EPSILON,
		);
	});

	test("intensity adds to the coach", () => {
		assert.closeTo(developmentEffect(0.5, "light"), -0.02, EPSILON);
		assert.closeTo(developmentEffect(0.5, "hard"), 0.03, EPSILON);
	});

	test("hard raises injuries, light lowers them, normal is exactly one", () => {
		assert.strictEqual(
			injuryFactor({ focus: "balanced", intensity: "normal" }),
			1,
		);
		assert.isAbove(injuryFactor({ focus: "balanced", intensity: "hard" }), 1);
		assert.isBelow(injuryFactor({ focus: "balanced", intensity: "light" }), 1);
	});
});

describe("focus", () => {
	test("the other ratings pay back what the focus adds, so total growth is unchanged", () => {
		for (const focus of TRAINING_FOCI) {
			const n = FOCUS_RATINGS[focus].length;
			const total =
				n * (1 + FOCUS_BOOST) +
				(DEVELOPED_RATING_COUNT - n) * (1 - focusCost(n));
			assert.closeTo(total, DEVELOPED_RATING_COUNT, EPSILON, focus);
		}
		assert.strictEqual(focusCost(0), 0);
	});

	test("a context carries the keys, the boost and the cost", () => {
		const context = developmentContext(0.5, {
			focus: "passing",
			intensity: "normal",
		})!;
		assert.sameMembers([...context.focusKeys], ["thv", "thp", "tha"]);
		assert.strictEqual(context.focusGain, 1 + FOCUS_BOOST);
		assert.closeTo(context.otherGain, 1 - focusCost(3), EPSILON);
		assert.strictEqual(context.effectBonus, 0);
	});

	test("balanced at a hard camp keeps the keys empty and the gains at one", () => {
		const context = developmentContext(0.5, {
			focus: "balanced",
			intensity: "hard",
		})!;
		assert.strictEqual(context.focusKeys.size, 0);
		assert.strictEqual(context.otherGain, 1);
	});
});

describe("plans", () => {
	test("teachers and motivators train hard, game managers light, others normal", () => {
		assert.strictEqual(defaultPlan("teacher").intensity, "hard");
		assert.strictEqual(defaultPlan("motivator").intensity, "hard");
		assert.strictEqual(defaultPlan("gameManager").intensity, "light");
		assert.strictEqual(defaultPlan("offensiveMind").intensity, "normal");
		assert.deepStrictEqual(defaultPlan(undefined), NEUTRAL_PLAN);
	});

	test("a plan the team set wins, otherwise a league with traits uses the coach's default", () => {
		const set = { focus: "coverage", intensity: "light" } as const;
		assert.deepStrictEqual(
			effectivePlan({ training: set }, staffWith(undefined)),
			set,
		);
		assert.deepStrictEqual(
			effectivePlan({}, staffWith(undefined)),
			NEUTRAL_PLAN,
		);
	});

	test("input from the UI is checked", () => {
		assert.isTrue(isTrainingPlan({ focus: "passing", intensity: "hard" }));
		assert.isFalse(isTrainingPlan({ focus: "passing", intensity: "brutal" }));
		assert.isFalse(isTrainingPlan({ focus: "golf", intensity: "hard" }));
		assert.isFalse(isTrainingPlan(null));
		assert.isFalse(isTrainingPlan("hard"));
	});

	test("an AI plan takes the weak group and the coach's intensity", () => {
		assert.deepStrictEqual(aiPlan("blocking", "teacher"), {
			focus: "blocking",
			intensity: "hard",
		});
		assert.deepStrictEqual(aiPlan(undefined, "gameManager"), {
			focus: "balanced",
			intensity: "light",
		});
	});
});

describe("weakest group", () => {
	const roster = (
		strengths: Partial<Record<string, number>>,
	): RosterPlayer[] => {
		const counts: Record<string, number> = {
			QB: 1,
			RB: 1,
			OL: 5,
			DL: 4,
			LB: 3,
			CB: 3,
			S: 2,
		};
		return Object.entries(counts).flatMap(([pos, count]) =>
			Array.from({ length: count }, () => ({ pos, ovr: strengths[pos] ?? 60 })),
		);
	};

	test("picks the group furthest below the league, in that group's own spread", () => {
		const rosters = new Map([
			[0, roster({ OL: 40 })],
			[1, roster({ QB: 50 })],
			[2, roster({})],
			[3, roster({ QB: 70, OL: 70 })],
		]);
		const focus = weakestFocusByTeam(rosters);
		assert.strictEqual(focus.get(0), "blocking");
		assert.strictEqual(focus.get(1), "passing");
	});

	test("a team without a position is weakest there", () => {
		const rosters = new Map([
			[0, roster({}).filter((p) => p.pos !== "DL")],
			[1, roster({})],
			[2, roster({})],
		]);
		assert.strictEqual(weakestFocusByTeam(rosters).get(0), "passRush");
	});
});
