import { DASH } from "./dash.ts";
import { assert, describe, test } from "vitest";
import type { ExecutiveMemory } from "../../../../common/executiveTypes.ts";
import { clockIndex, recordMemory } from "../kernel/memory.ts";
import {
	applyToPerson,
	BUDGET_STEP_LEVELS,
	describeEffect,
	effectOf,
	PATIENCE_MOOD_NUDGE,
	RELUCTANT_SHARE,
	YOUTH_NUDGE,
} from "./effects.ts";
import { meetingRows } from "./history.ts";
import { moodSignal, signalsFor } from "./signals.ts";
import { rosterShare, stanceOf, UNTOUCHABLE_SHARE } from "./stance.ts";
import {
	NEUTRAL_FROM,
	relationshipWord,
	TRUSTING_ABOVE,
	WARM_ABOVE,
	WARY_FROM,
} from "./words.ts";
import { isInvalid, parseRequest, validateRequest } from "./validate.ts";
import { coach, gm, owner, SEASON, WEEK } from "../testing/meetingPeople.ts";

describe("relationshipWord", () => {
	test("each band maps to its word and no memories read as neutral", () => {
		const word = (relationship: number | undefined) =>
			relationshipWord({ relationship });
		assert.strictEqual(word(undefined), "Neutral");
		assert.strictEqual(word(TRUSTING_ABOVE + 0.01), "Trusting");
		assert.strictEqual(word(WARM_ABOVE + 0.01), "Warm");
		assert.strictEqual(word(NEUTRAL_FROM), "Neutral");
		assert.strictEqual(word(WARY_FROM), "Wary");
		assert.strictEqual(word(WARY_FROM - 0.01), "Strained");
	});

	test("an owner's mood tilts the word and memories carry most of it", () => {
		assert.strictEqual(
			relationshipWord({ relationship: undefined, ownerMood: 2.5 }),
			"Warm",
		);
		assert.strictEqual(
			relationshipWord({ relationship: undefined, ownerMood: -0.2 }),
			"Wary",
		);
		assert.strictEqual(
			relationshipWord({ relationship: 0.9, ownerMood: -0.9 }),
			"Warm",
		);
		assert.strictEqual(
			relationshipWord({ relationship: -0.8, ownerMood: 2.5 }),
			"Wary",
		);
	});

	test("the mood signal is bounded", () => {
		assert.strictEqual(moodSignal(50), 1);
		assert.strictEqual(moodSignal(-50), -1);
		assert.strictEqual(moodSignal(undefined), 0);
	});
});

describe("stanceOf", () => {
	test("the best of the roster are untouchable and the worst available", () => {
		assert.strictEqual(stanceOf(0, 0.5), "untouchable");
		assert.strictEqual(stanceOf(0.4, 0.5), "wouldListen");
		assert.strictEqual(stanceOf(0.9, 0.5), "available");
	});

	test("an attached GM guards more of his roster than a detached one", () => {
		const share = UNTOUCHABLE_SHARE + 0.05;
		assert.strictEqual(stanceOf(share, 0.9), "untouchable");
		assert.strictEqual(stanceOf(share, 0.1), "wouldListen");
	});

	test("rosterShare spans zero to one", () => {
		assert.strictEqual(rosterShare(0, 53), 0);
		assert.strictEqual(rosterShare(52, 53), 1);
		assert.strictEqual(rosterShare(0, 1), 0);
	});
});

describe("effects", () => {
	test("only a yes changes the game", () => {
		for (const outcome of ["refused", "refusedAnnoyed"] as const) {
			assert.isUndefined(
				effectOf({
					topic: "budget",
					approach: "ask",
					outcome,
					choice: "coaching",
				}),
			);
		}
	});

	test("a budget yes raises the asked expense, more when insisted and half when reluctant", () => {
		const level = (
			approach: "ask" | "insist",
			outcome: "agreed" | "agreedReluctantly",
		) => {
			const effect = effectOf({
				topic: "budget",
				approach,
				outcome,
				choice: "facilities",
			});
			assert.strictEqual(effect?.kind, "budget");
			return effect?.kind === "budget" ? effect.levels : 0;
		};
		assert.strictEqual(level("ask", "agreed"), BUDGET_STEP_LEVELS);
		assert.isAbove(level("insist", "agreed"), level("ask", "agreed"));
		assert.strictEqual(
			level("ask", "agreedReluctantly"),
			BUDGET_STEP_LEVELS * RELUCTANT_SHARE,
		);
	});

	test("patience nudges the owner's mood by a small bounded step", () => {
		const effect = effectOf({
			topic: "patience",
			approach: "ask",
			outcome: "agreed",
		});
		assert.deepEqual(effect, {
			kind: "ownerMood",
			amount: PATIENCE_MOOD_NUDGE,
		});
		assert.isBelow(PATIENCE_MOOD_NUDGE, 0.1);
	});

	test("each topic yields the effect it describes", () => {
		const of = (
			topic: Parameters<typeof effectOf>[0]["topic"],
			approach: Parameters<typeof effectOf>[0]["approach"],
			choice?: "airRaid" | "passRush",
		) =>
			effectOf({
				topic,
				approach,
				outcome: "agreed",
				...(choice === undefined ? {} : { choice }),
			});
		assert.deepEqual(of("plan", "rebuild"), {
			kind: "plan",
			direction: "rebuild",
		});
		assert.strictEqual(of("coachJob", "fire")?.kind, "fireCoach");
		assert.strictEqual(of("coachJob", "keep")?.kind, "keepCoach");
		assert.deepEqual(of("training", "ask", "passRush"), {
			kind: "training",
			focus: "passRush",
		});
		assert.deepEqual(of("scheme", "ask", "airRaid"), {
			kind: "scheme",
			offense: "airRaid",
		});
		assert.deepEqual(of("youngPlayer", "ask"), {
			kind: "youth",
			amount: YOUTH_NUDGE,
		});
		assert.strictEqual(of("confidence", "back")?.kind, "rapport");
		assert.isUndefined(of("confidence", "challenge"));
		assert.isUndefined(of("tradeTalks", "ask"));
		assert.isUndefined(of("askPlayer", "ask"));
	});

	test("every effect has a plain description", () => {
		const effects = [
			{ kind: "budget", expense: "coaching", levels: 10 },
			{ kind: "ownerMood", amount: 0.05 },
			{ kind: "plan", direction: "contend" },
			{ kind: "fireCoach" },
			{ kind: "keepCoach" },
			{ kind: "training", focus: "kicking" },
			{ kind: "youth", amount: 0.02 },
			{ kind: "scheme", offense: "spread" },
			{ kind: "rapport", amount: 0.05 },
		] as const;
		for (const effect of effects) {
			assert.notMatch(describeEffect(effect), /undefined/);
			assert.notMatch(describeEffect(effect), DASH);
		}
	});

	test("a scheme yes changes only the offense and a youth nudge stays under the cap", () => {
		const c = coach({ youth: 0.995 });
		const switched = applyToPerson(c, { kind: "scheme", offense: "airRaid" });
		assert.strictEqual(
			switched.role === "coach" && switched.scheme.offense,
			"airRaid",
		);
		assert.strictEqual(
			switched.role === "coach" && switched.scheme.defense,
			"fourThree",
		);
		const nudged = applyToPerson(c, { kind: "youth", amount: YOUTH_NUDGE });
		assert.strictEqual(nudged.role === "coach" && nudged.traits.youth, 1);
	});

	test("rapport moves the open tenure and stays between zero and one", () => {
		const up = applyToPerson(coach(), { kind: "rapport", amount: 0.05 });
		assert.closeTo(up.tenures[0]!.rapport ?? 0, 0.55, 1e-9);
		const high = applyToPerson(
			{ ...coach(), tenures: [{ ...coach().tenures[0]!, rapport: 0.99 }] },
			{ kind: "rapport", amount: 0.05 },
		);
		assert.strictEqual(high.tenures[0]!.rapport, 1);
	});

	test("owners and GMs are untouched by effects that live on a coach", () => {
		const o = owner();
		assert.strictEqual(
			applyToPerson(o, { kind: "scheme", offense: "spread" }),
			o,
		);
		const g = gm();
		assert.strictEqual(applyToPerson(g, undefined), g);
	});
});

describe("history", () => {
	const row = (week: number, season = SEASON): ExecutiveMemory => ({
		kind: "meeting",
		season,
		week,
		intensity: 0.4,
		valence: 0.2,
		pids: [],
		dpids: [],
		meeting: {
			topic: "plan",
			approach: "contend",
			outcome: "agreed",
			line: `week ${week}`,
		},
	});

	test("rows come newest first and keep the person's line", () => {
		const trade: ExecutiveMemory = {
			...row(9),
			kind: "trade",
			meeting: undefined,
		};
		const rows = meetingRows([row(2), trade, row(8), row(5, SEASON - 1)]);
		assert.deepEqual(
			rows.map((r) => r.line),
			["week 8", "week 2", "week 5"],
		);
		assert.deepEqual(Object.keys(rows[0]!).toSorted(), [
			"approach",
			"line",
			"outcome",
			"season",
			"topic",
			"week",
		]);
	});

	test("a row carries the choice made and an older row simply omits it", () => {
		const chosen: ExecutiveMemory = {
			...row(6),
			meeting: { ...row(6).meeting!, topic: "training", choice: "passing" },
		};
		const [withChoice, without] = meetingRows([chosen, row(2)]);
		assert.strictEqual(withChoice!.choice, "passing");
		assert.notProperty(without!, "choice");
	});

	test("meetings stay separate rows in memory even with the same sign", () => {
		const now = { season: SEASON, week: WEEK };
		const once = recordMemory([], row(3), now);
		const twice = recordMemory(once, row(4), now);
		assert.lengthOf(twice, 2);
		assert.lengthOf(meetingRows(twice), 2);
	});

	test("a meeting memory decays like any other", () => {
		const m = row(3);
		assert.isAbove(clockIndex({ season: SEASON, week: 3 }), 0);
		assert.strictEqual(m.kind, "meeting");
	});

	test("history rows hide valence and intensity", () => {
		const keys = Object.keys(meetingRows([row(1)])[0]!);
		assert.notInclude(keys, "valence");
		assert.notInclude(keys, "intensity");
	});
});

describe("signals", () => {
	test("traits are centered and a person with no memories has no relationship signal", () => {
		const s = signalsFor(
			owner({ frugality: 0.9 }),
			{ winPct: 0.75 },
			{ season: SEASON, week: WEEK },
		);
		assert.closeTo(s.frugality ?? 0, 0.8, 1e-9);
		assert.closeTo(s.record ?? 0, 0.5, 1e-9);
		assert.strictEqual(s.relationship, 0);
	});

	test("only an owner reads the owner mood", () => {
		const facts = { ownerMood: 3 };
		const now = { season: SEASON, week: WEEK };
		assert.isAbove(signalsFor(owner(), facts, now).mood ?? 0, 0);
		assert.strictEqual(signalsFor(coach(), facts, now).mood, 0);
	});
});

describe("request validation", () => {
	const known = { role: "owner" as const };

	test("shape errors name what is wrong", () => {
		assert.strictEqual(parseRequest(undefined), "unknownPerson");
		assert.strictEqual(
			parseRequest({ eid: "x", topic: "budget", approach: "ask" }),
			"unknownPerson",
		);
		assert.strictEqual(
			parseRequest({ eid: 1, topic: "nope", approach: "ask" }),
			"badTopic",
		);
		assert.strictEqual(
			parseRequest({ eid: 1, topic: "budget", approach: "press" }),
			"badApproach",
		);
		assert.strictEqual(
			parseRequest({ eid: 1, topic: "budget" }),
			"badApproach",
		);
		const ok = parseRequest({
			eid: 1,
			topic: "budget",
			approach: "ask",
			choice: "coaching",
		});
		assert.isFalse(isInvalid(ok));
	});

	test("a prototype key is not a topic or an approach", () => {
		assert.strictEqual(
			parseRequest({ eid: 1, topic: "toString", approach: "ask" }),
			"badTopic",
		);
		assert.strictEqual(
			parseRequest({ eid: 1, topic: "budget", approach: "constructor" }),
			"badApproach",
		);
	});

	test("a topic must belong to the person's role", () => {
		const request = {
			eid: 1,
			topic: "scheme" as const,
			approach: "ask" as const,
			choice: "airRaid" as const,
		};
		assert.strictEqual(validateRequest(owner(), request, known), "badTopic");
		assert.isUndefined(validateRequest(coach(), request, { role: "coach" }));
	});

	test("a choice is required, valid and different from what is there", () => {
		const base = { eid: 1, topic: "scheme" as const, approach: "ask" as const };
		const run = (choice?: "airRaid" | "westCoast" | "passRush") =>
			validateRequest(
				coach(),
				{ ...base, ...(choice === undefined ? {} : { choice }) },
				{ role: "coach" },
			);
		assert.strictEqual(run(), "badChoice");
		assert.strictEqual(run("passRush"), "badChoice");
		assert.strictEqual(run("westCoast"), "badChoice");
		assert.isUndefined(run("airRaid"));
		const training = {
			eid: 1,
			topic: "training" as const,
			approach: "ask" as const,
			choice: "passing" as const,
		};
		assert.strictEqual(
			validateRequest(coach(), training, {
				role: "coach",
				currentFocus: "passing",
			}),
			"badChoice",
		);
	});

	test("asking about a player needs a player on that GM's roster", () => {
		const request = {
			eid: 1,
			topic: "askPlayer" as const,
			approach: "ask" as const,
		};
		assert.strictEqual(
			validateRequest(gm(), request, { role: "gm" }),
			"badPlayer",
		);
		assert.isUndefined(
			validateRequest(gm(), request, { role: "gm", playerPid: 4 }),
		);
	});
});
