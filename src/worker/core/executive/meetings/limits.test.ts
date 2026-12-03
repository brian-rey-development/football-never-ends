import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { ExecutiveMemory } from "../../../../common/executiveTypes.ts";
import type { MeetingRecord } from "../../../../common/meetingsTypes.ts";
import {
	blockOf,
	OWNER_MEETINGS_PER_SEASON,
	type BlockContext,
} from "./blocks.ts";
import {
	coach,
	context,
	gm,
	owner,
	SEASON,
	WEEK,
} from "../testing/meetingPeople.ts";

const NOW = { season: SEASON, week: WEEK };

const meeting = (
	record: Partial<MeetingRecord>,
	at: Partial<ExecutiveMemory> = {},
): ExecutiveMemory => ({
	kind: "meeting",
	season: SEASON,
	week: WEEK - 2,
	intensity: 0.5,
	valence: 0.3,
	pids: [],
	dpids: [],
	meeting: {
		topic: "budget",
		approach: "ask",
		outcome: "agreed",
		line: "Done.",
		...record,
	},
	...at,
});

const block = (overrides: Partial<BlockContext> = {}): BlockContext => ({
	...context().block,
	...overrides,
});

describe("meeting limits", () => {
	test("nothing blocks a first meeting in season", () => {
		assert.isUndefined(blockOf(owner(), "budget", block(), NOW, "coaching"));
	});

	test("a second meeting with the same person in one week is turned away", () => {
		const met = {
			...coach(),
			memories: [meeting({ topic: "training" }, { week: WEEK })],
		};
		assert.strictEqual(blockOf(met, "scheme", block(), NOW), "metThisWeek");
		assert.isUndefined(
			blockOf(
				{ ...met, memories: [meeting({}, { week: WEEK - 1 })] },
				"scheme",
				block(),
				NOW,
			),
		);
	});

	test("a meeting last season does not count against this week", () => {
		const old = {
			...coach(),
			memories: [meeting({}, { season: SEASON - 1, week: WEEK })],
		};
		assert.isUndefined(blockOf(old, "scheme", block(), NOW));
	});

	test("an owner meets the user at most twice a season", () => {
		const memories = Array.from({ length: OWNER_MEETINGS_PER_SEASON }, (_, i) =>
			meeting({}, { week: i + 1 }),
		);
		assert.strictEqual(
			blockOf({ ...owner(), memories }, "plan", block(), NOW),
			"ownerLimit",
		);
		const lastYear = memories.map((m) => ({ ...m, season: SEASON - 1 }));
		assert.isUndefined(
			blockOf({ ...owner(), memories: lastYear }, "plan", block(), NOW),
		);
	});

	test("a coach has no seasonal limit beyond the weekly one", () => {
		const memories = [1, 2, 3].map((week) =>
			meeting({ topic: "training" }, { week }),
		);
		assert.isUndefined(
			blockOf({ ...coach(), memories }, "scheme", block(), NOW),
		);
	});

	test("no meetings during the fantasy or expansion draft", () => {
		for (const phase of [PHASE.FANTASY_DRAFT, PHASE.EXPANSION_DRAFT]) {
			assert.strictEqual(
				blockOf(owner(), "plan", block({ phase }), NOW),
				"draftPhase",
			);
		}
	});

	test("the owner cannot grant time twice in one season", () => {
		const granted = {
			...owner(),
			memories: [meeting({ topic: "patience" }, { week: 1 })],
		};
		assert.strictEqual(
			blockOf(granted, "patience", block(), NOW),
			"alreadyGranted",
		);
		const refused = {
			...owner(),
			memories: [
				meeting({ topic: "patience", outcome: "refused" }, { week: 1 }),
			],
		};
		assert.isUndefined(blockOf(refused, "patience", block(), NOW));
	});

	test("asking for patience needs an owner who is judging", () => {
		assert.strictEqual(
			blockOf(owner(), "patience", block({ noPressure: true }), NOW),
			"noPressure",
		);
	});

	test("the budget is off, or maxed for what was asked", () => {
		assert.strictEqual(
			blockOf(owner(), "budget", block({ budgetOn: false }), NOW),
			"budgetOff",
		);
		const maxed = block({ budgetLevels: { coaching: 100, facilities: 40 } });
		assert.strictEqual(
			blockOf(owner(), "budget", maxed, NOW, "coaching"),
			"budgetMaxed",
		);
		assert.isUndefined(blockOf(owner(), "budget", maxed, NOW, "facilities"));
		assert.isUndefined(blockOf(owner(), "budget", maxed, NOW));
	});

	test("the head coach job and young player topics need someone to talk about", () => {
		assert.strictEqual(
			blockOf(owner(), "coachJob", block({ hasCoach: false }), NOW),
			"noCoach",
		);
		assert.strictEqual(
			blockOf(coach(), "youngPlayer", block({ hasYoungPlayer: false }), NOW),
			"noYoungPlayer",
		);
	});

	test("trade talks close with the deadline and reopen after the season", () => {
		for (const phase of [PHASE.AFTER_TRADE_DEADLINE, PHASE.PLAYOFFS]) {
			assert.strictEqual(
				blockOf(gm(), "tradeTalks", block({ phase }), NOW),
				"tradeWindowClosed",
			);
		}
		for (const phase of [
			PHASE.REGULAR_SEASON,
			PHASE.DRAFT,
			PHASE.FREE_AGENCY,
		]) {
			assert.isUndefined(blockOf(gm(), "tradeTalks", block({ phase }), NOW));
		}
	});

	test("smoothing things over is offered only to a GM with a bad memory of the user", () => {
		assert.strictEqual(blockOf(gm(), "grievance", block(), NOW), "noGrievance");
		const warm = { ...gm(), memories: [meeting({ topic: "tradeTalks" })] };
		assert.strictEqual(blockOf(warm, "grievance", block(), NOW), "noGrievance");
		const sour = {
			...gm(),
			memories: [
				meeting(
					{ topic: "tradeTalks", outcome: "refusedAnnoyed" },
					{ valence: -0.6, week: 1 },
				),
			],
		};
		assert.isUndefined(blockOf(sour, "grievance", block(), NOW));
	});
});
