import { DASH } from "./dash.ts";
import { assert, describe, test } from "vitest";
import type { Executive } from "../../../../common/executiveTypes.ts";
import type {
	MeetingOutcome,
	MeetingRequest,
} from "../../../../common/meetingsTypes.ts";
import { relationship } from "../kernel/memory.ts";
import { isAgreed } from "./outcome.ts";
import { resolveMeeting, type MeetingContext } from "./resolve.ts";
import { meetingRows } from "./history.ts";
import {
	coach,
	context,
	gm,
	owner,
	SEASON,
	WEEK,
} from "../testing/meetingPeople.ts";

const NOW = { season: SEASON, week: WEEK };

const run = (
	person: Executive,
	request: Omit<MeetingRequest, "eid">,
	ctx: MeetingContext = context(),
) => {
	const result = resolveMeeting(person, { eid: person.eid, ...request }, ctx);
	assert.isTrue(result.ok);
	return result.ok ? result.resolved : assert.fail("blocked");
};

const outcomes = (
	person: Executive,
	request: Omit<MeetingRequest, "eid">,
	seeds = 200,
) => {
	const counts = new Map<MeetingOutcome, number>();
	for (let seed = 0; seed < seeds; seed++) {
		const { outcome } = run(person, request, context({ seed }));
		counts.set(outcome, (counts.get(outcome) ?? 0) + 1);
	}
	return counts;
};

describe("resolveMeeting", () => {
	test("the same person, moment and topic always end the same way", () => {
		const request = {
			topic: "budget",
			approach: "ask",
			choice: "coaching",
		} as const;
		const a = run(owner(), request);
		const b = run(owner(), request);
		assert.strictEqual(a.outcome, b.outcome);
		assert.strictEqual(a.line, b.line);
	});

	test("it writes one meeting memory with the topic, outcome and the person's line", () => {
		const resolved = run(owner(), { topic: "plan", approach: "contend" });
		const [memory] = resolved.next.memories;
		assert.lengthOf(resolved.next.memories, 1);
		assert.strictEqual(memory?.kind, "meeting");
		assert.strictEqual(memory?.meeting?.topic, "plan");
		assert.strictEqual(memory?.meeting?.outcome, resolved.outcome);
		assert.strictEqual(memory?.meeting?.line, resolved.line);
		assert.strictEqual(memory?.season, SEASON);
		assert.strictEqual(memory?.week, WEEK);
		assert.deepEqual(
			meetingRows(resolved.next.memories).map((r) => r.line),
			[resolved.line],
		);
	});

	test("the memory pushes the relationship the way the outcome went", () => {
		for (let seed = 0; seed < 40; seed++) {
			const { outcome, next } = run(
				owner(),
				{ topic: "plan", approach: "contend" },
				context({ seed }),
			);
			const rel = relationship(next.memories, NOW)!;
			assert.strictEqual(
				rel > 0,
				outcome === "agreed" || outcome === "agreedReluctantly",
				outcome,
			);
		}
	});

	test("a second meeting in the same week is turned away with a reason", () => {
		const first = run(coach(), {
			topic: "scheme",
			approach: "ask",
			choice: "airRaid",
		});
		const second = resolveMeeting(
			first.next,
			{ eid: 200, topic: "training", approach: "ask", choice: "passing" },
			context(),
		);
		assert.deepEqual(second, { ok: false, reason: "metThisWeek" });
	});

	test("a yes to a scheme change moves the coach's offense and a no leaves it", () => {
		const agreed = new Set<string>();
		const kept = new Set<string>();
		for (let seed = 0; seed < 60; seed++) {
			const { outcome, next } = run(
				coach({ offense: 0.5 }),
				{ topic: "scheme", approach: "ask", choice: "airRaid" },
				context({ seed }),
			);
			const offense = next.role === "coach" ? next.scheme.offense : "";
			(isAgreed(outcome) ? agreed : kept).add(offense);
		}
		assert.deepEqual([...agreed], ["airRaid"]);
		assert.deepEqual([...kept], ["westCoast"]);
	});

	test("a yes to playing a young player nudges the coach's youth by the cap", () => {
		for (let seed = 0; seed < 60; seed++) {
			const { outcome, next } = run(
				coach({ youth: 0.7 }),
				{ topic: "youngPlayer", approach: "ask" },
				context({ seed }),
			);
			const youth = next.role === "coach" ? next.traits.youth : 0;
			assert.closeTo(youth, isAgreed(outcome) ? 0.72 : 0.7, 1e-9);
		}
	});

	test("insisting wins a bigger budget step but a refusal hurts more", () => {
		const ask = {
			topic: "budget",
			approach: "ask",
			choice: "coaching",
		} as const;
		const insist = { ...ask, approach: "insist" } as const;
		const frugal = owner({ frugality: 0.85 });
		const askedYes = outcomes(frugal, ask);
		const insistedYes = outcomes(frugal, insist);
		const yes = (m: Map<MeetingOutcome, number>) =>
			(m.get("agreed") ?? 0) + (m.get("agreedReluctantly") ?? 0);
		assert.isBelow(yes(insistedYes), yes(askedYes));

		let askCost = 0;
		let insistCost = 0;
		for (let seed = 0; seed < 200; seed++) {
			const a = run(frugal, ask, context({ seed }));
			const b = run(frugal, insist, context({ seed }));
			askCost += isAgreed(a.outcome) ? 0 : (a.next.memories[0]?.valence ?? 0);
			insistCost += isAgreed(b.outcome)
				? 0
				: (b.next.memories[0]?.valence ?? 0);
		}
		assert.isBelow(insistCost / 200, askCost / 200 - 0.05);
	});

	test("a frugal owner says yes to a budget less often than a generous one", () => {
		const request = {
			topic: "budget",
			approach: "ask",
			choice: "coaching",
		} as const;
		const yes = (m: Map<MeetingOutcome, number>) =>
			(m.get("agreed") ?? 0) + (m.get("agreedReluctantly") ?? 0);
		assert.isBelow(
			yes(outcomes(owner({ frugality: 0.9 }), request)),
			yes(outcomes(owner({ frugality: 0.1 }), request)) - 40,
		);
	});

	test("every outcome is reachable for a neutral owner", () => {
		const seen = outcomes(
			owner(),
			{ topic: "budget", approach: "ask", choice: "coaching" },
			400,
		);
		assert.sameMembers(
			[...seen.keys()],
			["agreed", "agreedReluctantly", "refused", "refusedAnnoyed"],
		);
	});

	test("the owner's line uses real facts and no placeholder is left", () => {
		for (let seed = 0; seed < 40; seed++) {
			const { line } = run(
				owner(),
				{ topic: "budget", approach: "ask", choice: "facilities" },
				context({ seed }),
			);
			assert.notMatch(line, /{|}|undefined/);
			assert.match(line, /facilities|Chicago|twentieth|5-5/);
		}
	});

	test("a GM who opens up gives the stance that matches his answer", () => {
		for (let seed = 0; seed < 60; seed++) {
			const { outcome, stance, line } = run(
				gm({ candor: 0.9 }),
				{ topic: "askPlayer", approach: "ask", pid: 12 },
				context({ seed, stance: "available" }),
			);
			if (isAgreed(outcome)) {
				assert.strictEqual(stance, "available");
				assert.match(line, /Jalen Brooks/);
			} else {
				assert.isUndefined(stance);
			}
		}
	});

	test("open trade talks leave the GM warmer toward the user", () => {
		let warmed = 0;
		for (let seed = 0; seed < 100; seed++) {
			const { outcome, next } = run(
				gm({ activity: 0.9 }),
				{ topic: "tradeTalks", approach: "ask" },
				context({ seed }),
			);
			if (isAgreed(outcome)) {
				assert.isAbove(relationship(next.memories, NOW)!, 0);
				warmed += 1;
			}
		}
		assert.isAbove(warmed, 40);
	});

	test("smoothing over a grievance raises a sour relationship", () => {
		const sour = {
			...gm(),
			memories: [
				{
					kind: "rejectedOffer" as const,
					season: SEASON,
					week: WEEK - 3,
					intensity: 0.5,
					valence: -0.6,
					pids: [],
					dpids: [],
				},
			],
		};
		let repaired = 0;
		for (let seed = 0; seed < 100; seed++) {
			const { outcome, next } = run(
				sour,
				{ topic: "grievance", approach: "own" },
				context({ seed }),
			);
			if (isAgreed(outcome)) {
				assert.isAbove(
					relationship(next.memories, NOW)!,
					relationship(sour.memories, NOW)!,
				);
				repaired += 1;
			}
		}
		assert.isAbove(repaired, 20);
	});

	test("a GM's voice never leaks his habit tokens into a refusal line as undefined", () => {
		for (let seed = 0; seed < 60; seed++) {
			const { line } = run(
				gm(),
				{ topic: "tradeTalks", approach: "press" },
				context({ seed }),
			);
			assert.notMatch(line, /undefined|\s{2}/);
			assert.notMatch(line, DASH);
		}
	});

	test("a blocked topic never writes anything", () => {
		const blocked = resolveMeeting(
			owner(),
			{ eid: 100, topic: "budget", approach: "ask", choice: "coaching" },
			context({ block: { ...context().block, budgetOn: false } }),
		);
		assert.deepEqual(blocked, { ok: false, reason: "budgetOff" });
	});
});
