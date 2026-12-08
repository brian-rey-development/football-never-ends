import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { Executive } from "../../../../common/executiveTypes.ts";
import { coordinatorsOf } from "../../../../test/gmFixtures.ts";
import { AT, coachOf, tenureOf } from "../testing/coachKit.ts";
import { planCoordinators, planStaff } from "./plan.ts";

const USER_TID = 0;
const TEAMS = [{ tid: 0 }, { tid: 1 }, { tid: 2 }];
const SEASON = AT.season;

const employed = (eid: number, tid: number) =>
	coachOf(eid, { tenures: [tenureOf(tid, SEASON - 3)] });

const fired = (eid: number, tid: number) =>
	coachOf(eid, {
		tenures: [{ ...tenureOf(tid, SEASON - 3, SEASON), endReason: "fired" }],
	});

const plan = (
	people: ReturnType<typeof employed>[],
	extra: Partial<Parameters<typeof planStaff>[0]> = {},
) =>
	planStaff({
		people,
		teams: TEAMS,
		at: AT,
		userTids: [USER_TID],
		spectator: false,
		...extra,
	});

describe("planStaff for head coaches", () => {
	test("an AI team without a coach is a vacancy to fill", () => {
		const { coachTids } = plan([employed(1, USER_TID), employed(2, 2)]);
		assert.deepStrictEqual(coachTids, [1]);
	});

	test("the user's team waits for him after he fired his coach", () => {
		const { coachTids } = plan([
			fired(1, USER_TID),
			employed(2, 1),
			employed(3, 2),
		]);
		assert.deepStrictEqual(coachTids, []);
	});

	test("a user's team that never had a coach is filled", () => {
		const { coachTids } = plan([employed(2, 1), employed(3, 2)]);
		assert.deepStrictEqual(coachTids, [USER_TID]);
	});

	test("the deadline before the regular season fills a waiting user's team", () => {
		const { coachTids } = plan(
			[fired(1, USER_TID), employed(2, 1), employed(3, 2)],
			{ fillUserVacancies: true, at: { ...AT, phase: PHASE.PRESEASON } },
		);
		assert.deepStrictEqual(coachTids, [USER_TID]);
	});

	test("in spectator mode no team waits", () => {
		const { coachTids } = plan(
			[fired(1, USER_TID), employed(2, 1), employed(3, 2)],
			{ spectator: true },
		);
		assert.deepStrictEqual(coachTids, [USER_TID]);
	});

	test("a team nobody runs any more is filled, whatever its past", () => {
		const { coachTids } = plan(
			[fired(1, USER_TID), employed(2, 1), employed(3, 2)],
			{ userTids: [] },
		);
		assert.deepStrictEqual(coachTids, [USER_TID]);
	});

	test("a coach whose team left the league is let go", () => {
		const { closed } = plan([employed(1, 9), employed(2, 1)]);
		assert.deepStrictEqual(
			closed.map((c) => c.eid),
			[1],
		);
	});
});

describe("planCoordinators", () => {
	const head = employed(1, 1);
	const pair = coordinatorsOf(head);

	const planFor = (people: Executive[], teams = TEAMS, founding = false) =>
		planCoordinators({ people, teams, at: AT, founding });

	const openingsOn = (people: Executive[], tid: number) =>
		planFor(people).openings.filter((o) => o.tid === tid);

	test.each([
		["a founded league", true, head.tenures[0]!.start],
		["an upgraded save", false, AT],
	])(
		"%s gives a head coach with no coordinators both",
		(_, founding, since) => {
			const { openings } = planFor([head], TEAMS, founding);
			assert.deepStrictEqual(
				openings.map((o) => [o.role, o.head.eid, o.start]),
				[
					["oc", 1, since],
					["dc", 1, since],
				],
			);
		},
	);

	test("a full pair stays", () => {
		const { closed } = planFor([head, ...pair]);
		assert.deepStrictEqual(closed, []);
		assert.deepStrictEqual(openingsOn([head, ...pair], 1), []);
	});

	test("a team without a head coach has no openings and lets its pair go", () => {
		const gone = fired(1, 1);
		const { closed, openings } = planFor([gone, ...pair]);
		assert.deepStrictEqual(openings, []);
		assert.deepStrictEqual(
			closed.map((c) => [c.role, c.tenures.at(-1)!.end]),
			[
				["oc", AT],
				["dc", AT],
			],
		);
	});

	test("a new head coach brings a new pair", () => {
		const next = employed(2, 1);
		const people = [fired(1, 1), next, ...pair];
		assert.lengthOf(planFor(people).closed, 2);
		assert.deepStrictEqual(
			openingsOn(people, 1).map((o) => o.head.eid),
			[2, 2],
		);
	});

	test("a team that left the league lets its pair go", () => {
		const { closed, openings } = planFor(
			[head, ...pair],
			[{ tid: 1, disabled: true } as { tid: number }],
		);
		assert.lengthOf(closed, 2);
		assert.deepStrictEqual(openings, []);
	});

	test("a replacement for one who retired under the same coach starts now", () => {
		const [oc, dc] = pair;
		const retired = {
			...oc!,
			tenures: [{ ...oc!.tenures[0]!, end: AT }],
		};
		const openings = openingsOn([head, retired, dc!], 1);
		assert.deepStrictEqual(
			openings.map((o) => [o.role, o.start]),
			[["oc", AT]],
		);
	});

	test("coordinators never count as the head coach of their team", () => {
		const { coachTids, ownerTids } = planStaff({
			people: [...pair],
			teams: TEAMS,
			at: AT,
		});
		assert.deepStrictEqual(coachTids, [0, 1, 2]);
		assert.deepStrictEqual(ownerTids, [0, 1, 2]);
	});
});
