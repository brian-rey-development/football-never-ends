import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import { AT, coachOf, tenureOf } from "../testing/coachKit.ts";
import { planStaff } from "./plan.ts";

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
