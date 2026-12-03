import { assert, describe, test } from "vitest";
import type {
	MeetingApproach,
	MeetingTopic,
} from "../../../../common/meetingsTypes.ts";
import {
	acceptance,
	decideOutcome,
	feelingFor,
	isAgreed,
	type OutcomeInput,
	type Signals,
} from "./outcome.ts";
import { meetingRng } from "../kernel/rng.ts";
import { TOPIC_CODE, TOPIC_SPECS } from "./spec.ts";

const input = (
	topic: MeetingTopic,
	approach: MeetingApproach,
	signals: Signals = {},
	extra: Partial<OutcomeInput> = {},
): OutcomeInput => ({
	topic,
	approach,
	signals,
	phase: "regular",
	...extra,
});

describe("acceptance", () => {
	test("every approach of every topic is a real chance at a neutral person", () => {
		for (const [topic, spec] of Object.entries(TOPIC_SPECS)) {
			for (const approach of Object.keys(spec.approaches)) {
				const p = acceptance(
					input(
						topic as MeetingTopic,
						approach as MeetingApproach,
						{},
						{
							choice: spec.choice === "expense" ? "coaching" : undefined,
						},
					),
				);
				assert.isAbove(p, 0.15, `${topic} ${approach}`);
				assert.isBelow(p, 0.85, `${topic} ${approach}`);
			}
		}
	});

	test("a frugal owner refuses a budget ask more than a generous one", () => {
		const frugal = acceptance(input("budget", "ask", { frugality: 0.8 }));
		const generous = acceptance(input("budget", "ask", { frugality: -0.8 }));
		assert.isBelow(frugal, generous - 0.2);
	});

	test("a patient owner grants time more than an ambitious one", () => {
		const patient = acceptance(
			input("patience", "ask", { patience: 0.8, ambition: -0.4 }),
		);
		const ambitious = acceptance(
			input("patience", "ask", { patience: -0.8, ambition: 0.6 }),
		);
		assert.isBelow(ambitious, patient - 0.3);
	});

	test("an ambitious owner takes a contend plan and a patient one a rebuild", () => {
		const hungry = { ambition: 0.8, patience: -0.6 };
		const calm = { ambition: -0.6, patience: 0.8 };
		assert.isAbove(
			acceptance(input("plan", "contend", hungry)),
			acceptance(input("plan", "rebuild", hungry)),
		);
		assert.isAbove(
			acceptance(input("plan", "rebuild", calm)),
			acceptance(input("plan", "contend", calm)),
		);
	});

	test("a meddling owner is likelier to approve a firing than a patient one", () => {
		const meddler = acceptance(
			input("coachJob", "fire", { involvement: 0.8, patience: -0.5 }),
		);
		const patient = acceptance(
			input("coachJob", "fire", { involvement: -0.5, patience: 0.8 }),
		);
		assert.isAbove(meddler, patient);
	});

	test("a young-leaning coach agrees to play prospects more than a veteran one", () => {
		const young = acceptance(input("youngPlayer", "ask", { youth: 0.7 }));
		const old = acceptance(input("youngPlayer", "ask", { youth: -0.7 }));
		assert.isAbove(young, old + 0.3);
	});

	test("a coach who skilled in his own offense resists a scheme change", () => {
		const skilled = acceptance(input("scheme", "ask", { offense: 0.8 }));
		const raw = acceptance(input("scheme", "ask", { offense: -0.8 }));
		assert.isBelow(skilled, raw);
	});

	test("an aggressive coach takes a challenge worse than a calm one", () => {
		const aggressive = acceptance(
			input("confidence", "challenge", { aggressiveness: 0.8 }),
		);
		const calm = acceptance(
			input("confidence", "challenge", { aggressiveness: -0.8 }),
		);
		assert.isBelow(aggressive, calm);
	});

	test("a coach takes support easier than a challenge", () => {
		assert.isAbove(
			acceptance(input("confidence", "back")),
			acceptance(input("confidence", "challenge")),
		);
	});

	test("an active GM opens trade talks more than a passive one", () => {
		const active = acceptance(input("tradeTalks", "ask", { activity: 0.8 }));
		const passive = acceptance(input("tradeTalks", "ask", { activity: -0.8 }));
		assert.isAbove(active, passive + 0.2);
	});

	test("a candid GM answers about a player more than a guarded one", () => {
		const candid = acceptance(input("askPlayer", "ask", { candor: 0.8 }));
		const guarded = acceptance(input("askPlayer", "ask", { candor: -0.8 }));
		assert.isAbove(candid, guarded + 0.2);
	});

	test("a warm relationship helps every topic and a cold one hurts it", () => {
		for (const [topic, spec] of Object.entries(TOPIC_SPECS)) {
			const approach = Object.keys(spec.approaches)[0] as MeetingApproach;
			const choice = spec.choice === "expense" ? "coaching" : undefined;
			const warm = acceptance(
				input(
					topic as MeetingTopic,
					approach,
					{ relationship: 0.8 },
					{ choice },
				),
			);
			const cold = acceptance(
				input(
					topic as MeetingTopic,
					approach,
					{ relationship: -0.8 },
					{ choice },
				),
			);
			assert.isAbove(warm, cold, topic);
		}
	});

	test("a winning team gets a budget and a losing one a rebuild", () => {
		assert.isAbove(
			acceptance(input("budget", "ask", { record: 0.8 })),
			acceptance(input("budget", "ask", { record: -0.8 })),
		);
		assert.isAbove(
			acceptance(input("plan", "rebuild", { record: -0.8 })),
			acceptance(input("plan", "rebuild", { record: 0.8 })),
		);
	});

	test("the season phase moves the odds", () => {
		const offseason = acceptance(
			input("budget", "ask", {}, { phase: "offseason" }),
		);
		const playoffs = acceptance(
			input("budget", "ask", {}, { phase: "playoffs" }),
		);
		assert.isAbove(offseason, playoffs);
	});

	test("an archetype shifts a coach's odds", () => {
		const teacher = acceptance(
			input("training", "ask", {}, { archetype: "teacher" }),
		);
		const manager = acceptance(
			input("training", "ask", {}, { archetype: "gameManager" }),
		);
		assert.isAbove(teacher, manager);
	});

	test("insisting lowers the odds of a yes", () => {
		for (const topic of [
			"budget",
			"training",
			"youngPlayer",
			"scheme",
		] as const) {
			const choice = topic === "budget" ? "coaching" : undefined;
			assert.isBelow(
				acceptance(input(topic, "insist", {}, { choice })),
				acceptance(input(topic, "ask", {}, { choice })),
				topic,
			);
		}
	});

	test("facilities are a harder ask than coaching", () => {
		assert.isBelow(
			acceptance(input("budget", "ask", {}, { choice: "facilities" })),
			acceptance(input("budget", "ask", {}, { choice: "coaching" })),
		);
	});

	test("odds stay inside the open interval whatever the signals", () => {
		const extreme = { frugality: 1, ambition: -1, relationship: -1, mood: -1 };
		const p = acceptance(input("budget", "insist", extreme));
		assert.isAbove(p, 0);
		assert.isBelow(
			acceptance(input("budget", "ask", { frugality: -1, relationship: 1 })),
			1,
		);
		assert.isAtLeast(p, 0.03);
	});
});

describe("decideOutcome", () => {
	test("a draw under the odds is a yes and over them a no", () => {
		assert.isTrue(isAgreed(decideOutcome(0.6, 0.1, 1, 0)));
		assert.isFalse(isAgreed(decideOutcome(0.6, 0.9, 1, 0)));
	});

	test("a yes close to the edge is a reluctant one", () => {
		assert.strictEqual(decideOutcome(0.6, 0.55, 1, 0), "agreedReluctantly");
		assert.strictEqual(decideOutcome(0.6, 0.1, 1, 0), "agreed");
	});

	test("a no far past the odds is an annoyed one and a near no is not", () => {
		assert.strictEqual(decideOutcome(0.5, 0.6, 1, 0), "refused");
		assert.strictEqual(decideOutcome(0.5, 0.95, 1, 0), "refusedAnnoyed");
	});

	test("a firm push and a cold relationship widen the annoyed band", () => {
		assert.strictEqual(decideOutcome(0.5, 0.75, 1, 0), "refused");
		assert.strictEqual(decideOutcome(0.5, 0.75, 1.6, 0), "refusedAnnoyed");
		assert.strictEqual(decideOutcome(0.5, 0.75, 1, -1), "refusedAnnoyed");
	});

	test("the share of each outcome follows the odds over a seeded run", () => {
		const rng = meetingRng(1, 2, 2030, 4, TOPIC_CODE.budget);
		const counts = { yes: 0, no: 0 };
		for (let i = 0; i < 2000; i++) {
			const outcome = decideOutcome(0.7, rng(), 1, 0);
			counts[isAgreed(outcome) ? "yes" : "no"] += 1;
		}
		assert.closeTo(counts.yes / 2000, 0.7, 0.04);
	});
});

describe("feelingFor", () => {
	test("a refusal after insisting costs more than one after asking", () => {
		const asked = feelingFor("refused", 1);
		const insisted = feelingFor("refused", 1.6);
		assert.isBelow(insisted.valence, asked.valence);
		assert.isBelow(
			feelingFor("refusedAnnoyed", 1.6).valence,
			feelingFor("refusedAnnoyed", 1).valence,
		);
	});

	test("a yes does not grow with the push and an angry no stings most", () => {
		assert.strictEqual(
			feelingFor("agreed", 1.6).valence,
			feelingFor("agreed", 1).valence,
		);
		assert.isAbove(
			feelingFor("agreed", 1).valence,
			feelingFor("agreedReluctantly", 1).valence,
		);
		assert.isBelow(
			feelingFor("refusedAnnoyed", 1).valence,
			feelingFor("refused", 1).valence,
		);
		assert.isAbove(feelingFor("agreedReluctantly", 1).valence, 0);
	});

	test("warmth scales a topic about the relationship and stays in range", () => {
		const warm = feelingFor("agreed", 1, 1.8);
		assert.isAbove(warm.valence, feelingFor("agreed", 1).valence);
		assert.isAtMost(warm.intensity, 1);
		assert.isAtLeast(feelingFor("refusedAnnoyed", 3, 3).valence, -1);
	});
});

describe("meetingRng", () => {
	test("the same moment replays and another topic or week does not", () => {
		const draw = (week: number, topic: MeetingTopic) =>
			meetingRng(5, 8, 2030, week, TOPIC_CODE[topic])();
		assert.strictEqual(draw(4, "budget"), draw(4, "budget"));
		assert.notStrictEqual(draw(4, "budget"), draw(5, "budget"));
		assert.notStrictEqual(draw(4, "budget"), draw(4, "patience"));
	});
});
