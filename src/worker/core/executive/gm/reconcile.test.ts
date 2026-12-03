import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type {
	GmExecutive,
	ExecutiveTenure,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { NEUTRAL_TRAITS } from "../kernel/traits.ts";
import { planReconcile, type ReconcileInput } from "./reconcile.ts";

const START: TenureMark = { season: 2026, phase: PHASE.PRESEASON };
const NOW: TenureMark = { season: 2027, phase: PHASE.REGULAR_SEASON };
const EARLIER: TenureMark = { season: 2027, phase: PHASE.PRESEASON };

const makeGm = (eid: number, tenures: ExecutiveTenure[]): GmExecutive => ({
	eid,
	role: "gm",
	firstName: "Test",
	lastName: `Gm${eid}`,
	gender: "male",
	born: { year: 1970 },
	background: "analytics",
	archetype: "gambler",
	traits: NEUTRAL_TRAITS,
	voice: {
		sentenceParts: 1,
		formality: 0.5,
		bluntness: 0.5,
		tics: [],
		ticRate: 0.25,
	},
	tenures,
	memories: [],
	quotes: [],
});

const employed = (eid: number, tid: number) =>
	makeGm(eid, [{ tid, start: START }]);

const teams = (count: number) =>
	Array.from({ length: count }, (_, tid) => ({ tid }));

const baseInput = (
	overrides: Partial<ReconcileInput> = {},
): ReconcileInput => ({
	executives: [employed(1, 0), employed(2, 1), employed(3, 2)],
	teams: teams(3),
	userTids: [],
	spectator: false,
	at: NOW,
	...overrides,
});

describe("planReconcile", () => {
	test("a league in sync needs no changes", () => {
		const plan = planReconcile(baseInput());
		assert.deepStrictEqual(plan, { closed: [], reopened: [], hireTids: [] });
	});

	test("a team with no GM gets one, which covers new and pre-version-77 leagues", () => {
		const plan = planReconcile(baseInput({ executives: [] }));
		assert.deepStrictEqual(plan.hireTids, [0, 1, 2]);
		assert.deepStrictEqual(plan.closed, []);
	});

	test("an expansion team gets a GM and the others keep theirs", () => {
		const plan = planReconcile(baseInput({ teams: teams(4) }));
		assert.deepStrictEqual(plan.hireTids, [3]);
		assert.deepStrictEqual(plan.closed, []);
	});

	test("the user taking over a team ends the AI GM's tenure there", () => {
		const plan = planReconcile(baseInput({ userTids: [1] }));
		assert.deepStrictEqual(plan.hireTids, []);
		assert.strictEqual(plan.closed.length, 1);
		const [gm] = plan.closed;
		assert.strictEqual(gm!.eid, 2);
		assert.deepStrictEqual(gm!.tenures, [{ tid: 1, start: START, end: NOW }]);
	});

	test("the user leaving a team gives it a new GM and keeps the old one as history", () => {
		const former = makeGm(2, [{ tid: 1, start: START, end: EARLIER }]);
		const plan = planReconcile(
			baseInput({
				executives: [employed(1, 0), former, employed(3, 2)],
				userTids: [],
			}),
		);
		assert.deepStrictEqual(plan, { closed: [], reopened: [], hireTids: [1] });
	});

	test("turning spectator mode on hires for the user's team and off ends it", () => {
		const user = baseInput({
			executives: [employed(2, 1), employed(3, 2)],
			userTids: [0],
		});
		assert.deepStrictEqual(planReconcile(user), {
			closed: [],
			reopened: [],
			hireTids: [],
		});
		const spectating = planReconcile({ ...user, spectator: true });
		assert.deepStrictEqual(spectating.hireTids, [0]);

		const everyone = baseInput({ userTids: [0, 1, 2], spectator: true });
		assert.deepStrictEqual(planReconcile(everyone), {
			closed: [],
			reopened: [],
			hireTids: [],
		});
		const back = planReconcile({ ...everyone, spectator: false });
		assert.strictEqual(back.closed.length, 3);
	});

	test("a disabled team ends its GM's tenure and a re-enabled team gets a new GM", () => {
		const disabledTeams = [{ tid: 0 }, { tid: 1, disabled: true }, { tid: 2 }];
		const plan = planReconcile(baseInput({ teams: disabledTeams }));
		assert.deepStrictEqual(plan.hireTids, []);
		assert.deepStrictEqual(
			plan.closed.map((gm) => gm.eid),
			[2],
		);

		const former = makeGm(2, [{ tid: 1, start: START, end: EARLIER }]);
		const reenabled = planReconcile(
			baseInput({ executives: [employed(1, 0), former, employed(3, 2)] }),
		);
		assert.deepStrictEqual(reenabled.hireTids, [1]);
	});

	test("a GM on a team that no longer exists ends their tenure", () => {
		const plan = planReconcile(baseInput({ teams: teams(2) }));
		assert.deepStrictEqual(
			plan.closed.map((gm) => gm.eid),
			[3],
		);
		assert.deepStrictEqual(plan.hireTids, []);
	});

	test("two open GMs on one team keep the lowest eid and end the other", () => {
		const plan = planReconcile(
			baseInput({
				executives: [
					employed(1, 0),
					employed(2, 1),
					employed(3, 2),
					employed(9, 1),
				],
			}),
		);
		assert.deepStrictEqual(
			plan.closed.map((gm) => gm.eid),
			[9],
		);
		assert.deepStrictEqual(plan.hireTids, []);
	});

	test("closing leaves the input unchanged and other tenures of the GM alone", () => {
		const past = { tid: 5, start: START, end: START };
		const gm = makeGm(2, [past, { tid: 1, start: START }]);
		const input = baseInput({
			executives: [employed(1, 0), gm, employed(3, 2)],
			userTids: [1],
		});
		const plan = planReconcile(input);
		assert.deepStrictEqual(plan.closed[0]!.tenures, [
			past,
			{ tid: 1, start: START, end: NOW },
		]);
		assert.strictEqual(gm.tenures[1]!.end, undefined);
	});

	test("applying the plan and planning again changes nothing", () => {
		const input = baseInput({ userTids: [1], teams: teams(4) });
		const plan = planReconcile(input);
		const closedByEid = new Map(plan.closed.map((gm) => [gm.eid, gm]));
		const hired = plan.hireTids.map((tid, i) =>
			makeGm(100 + i, [{ tid, start: NOW }]),
		);
		const executives = [
			...input.executives.map((gm) => closedByEid.get(gm.eid) ?? gm),
			...hired,
		];
		assert.deepStrictEqual(planReconcile({ ...input, executives }), {
			closed: [],
			reopened: [],
			hireTids: [],
		});
	});

	test("a team that gets a GM back at the same mark reopens the previous GM", () => {
		const former = makeGm(2, [{ tid: 1, start: START, end: NOW }]);
		const plan = planReconcile(
			baseInput({ executives: [employed(1, 0), former, employed(3, 2)] }),
		);
		assert.deepStrictEqual(plan.hireTids, []);
		assert.deepStrictEqual(plan.closed, []);
		assert.deepStrictEqual(
			plan.reopened.map((gm) => gm.eid),
			[2],
		);
		assert.deepStrictEqual(plan.reopened[0]!.tenures, [
			{ tid: 1, start: START },
		]);
	});

	test("an event logged in between means a new GM, not the old one back", () => {
		const ended = { ...NOW, eventEid: 10 };
		const former = makeGm(2, [{ tid: 1, start: START, end: ended }]);
		const plan = planReconcile(
			baseInput({
				executives: [employed(1, 0), former, employed(3, 2)],
				at: { ...NOW, eventEid: 11 },
			}),
		);
		assert.deepStrictEqual(plan.hireTids, [1]);
		assert.deepStrictEqual(plan.reopened, []);
	});

	test("a phase change with no event in between is still a new GM", () => {
		const ended = { ...NOW, eventEid: 10 };
		const former = makeGm(2, [{ tid: 1, start: START, end: ended }]);
		const plan = planReconcile(
			baseInput({
				executives: [employed(1, 0), former, employed(3, 2)],
				at: { season: 2027, phase: PHASE.PLAYOFFS, eventEid: 10 },
			}),
		);
		assert.deepStrictEqual(plan.hireTids, [1]);
		assert.deepStrictEqual(plan.reopened, []);
	});

	test("a GM already employed elsewhere is never reopened", () => {
		const busy = makeGm(2, [
			{ tid: 1, start: START, end: NOW },
			{ tid: 5, start: START },
		]);
		const plan = planReconcile(
			baseInput({
				executives: [employed(1, 0), busy, employed(3, 2)],
				teams: teams(6),
				userTids: [5],
			}),
		);
		assert.deepStrictEqual(plan.reopened, []);
		assert.deepStrictEqual(plan.hireTids, [1, 3, 4]);
	});

	test("a toggle on and off nothing in between returns every GM", () => {
		const taken = planReconcile(baseInput({ userTids: [1] }));
		const executives = baseInput().executives.map(
			(gm) => taken.closed.find((closed) => closed.eid === gm.eid) ?? gm,
		);
		const back = planReconcile(baseInput({ executives }));
		assert.deepStrictEqual(
			back.reopened.map((gm) => gm.eid),
			[2],
		);
		assert.deepStrictEqual(back.hireTids, []);
		assert.deepStrictEqual(back.reopened[0]!.tenures, [
			{ tid: 1, start: START },
		]);
	});

	test("a dismissed GM leaves with the reason and his team hires", () => {
		const plan = planReconcile(
			baseInput({ dismissed: new Map([[2, "fired"]]) }),
		);
		assert.deepStrictEqual(
			plan.closed.map((gm) => [gm.eid, gm.tenures]),
			[[2, [{ tid: 1, start: START, end: NOW, endReason: "fired" }]]],
		);
		assert.deepStrictEqual(plan.hireTids, [1]);
		assert.deepStrictEqual(plan.reopened, []);
	});

	test("the pressure of a job does not outlive it", () => {
		const hot = makeGm(2, [{ tid: 1, start: START, pressure: 0.8 }]);
		const plan = planReconcile(
			baseInput({
				executives: [employed(1, 0), hot, employed(3, 2)],
				dismissed: new Map([[2, "retired"]]),
			}),
		);
		assert.deepStrictEqual(plan.closed[0]!.tenures, [
			{ tid: 1, start: START, end: NOW, endReason: "retired" },
		]);
	});

	test("a fired GM is never handed the job back at the same mark", () => {
		const fired = planReconcile(
			baseInput({ dismissed: new Map([[2, "fired"]]) }),
		);
		const executives = baseInput().executives.map(
			(gm) => fired.closed.find((closed) => closed.eid === gm.eid) ?? gm,
		);
		const next = planReconcile(baseInput({ executives }));
		assert.deepStrictEqual(next.reopened, []);
		assert.deepStrictEqual(next.hireTids, [1]);
	});

	test("a dismissal for a GM without a job changes nothing", () => {
		const former = makeGm(9, [{ tid: 1, start: START, end: EARLIER }]);
		const plan = planReconcile(
			baseInput({
				executives: [...baseInput().executives, former],
				dismissed: new Map([[9, "fired"]]),
			}),
		);
		assert.deepStrictEqual(plan, { closed: [], reopened: [], hireTids: [] });
	});
});
