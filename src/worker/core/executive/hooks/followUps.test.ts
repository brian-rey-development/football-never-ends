import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { ExecutiveMemory } from "../../../../common/executiveTypes.ts";
import type { Player } from "../../../../common/types/player.ts";
import {
	isOutperforming,
	isSeriousInjury,
	resolveFollowUps,
} from "./followUps.ts";
import { INJURY_WATCH_WEEKS } from "./tuning.ts";

const GM_TID = 4;
const RECEIVED = 11;
const SENT = 12;
const SEASON = 2030;

const trade = (overrides: Partial<ExecutiveMemory> = {}): ExecutiveMemory => ({
	kind: "trade",
	season: SEASON,
	week: 2,
	intensity: 0.5,
	valence: 0.2,
	pids: [RECEIVED],
	dpids: [],
	eventEid: 31,
	follow: { weeksLeft: INJURY_WATCH_WEEKS, sent: [{ pid: SENT, ovr: 60 }] },
	...overrides,
});

const player = (
	pid: number,
	extra: { tid?: number; games?: number; ovr?: number; type?: string } = {},
) =>
	({
		pid,
		tid: extra.tid ?? GM_TID,
		injury: { type: extra.type ?? "Healthy", gamesRemaining: extra.games ?? 0 },
		ratings: [{ ovr: extra.ovr ?? 60 }],
	}) as unknown as Player;

const input = (
	memory: ExecutiveMemory,
	players: Player[],
	extra: { season?: number; firstDay?: boolean; week?: number } = {},
) => ({
	memory,
	gmTid: GM_TID,
	players: new Map(players.map((p) => [p.pid, p])),
	season: extra.season ?? SEASON,
	phase: PHASE.REGULAR_SEASON,
	week: extra.week ?? 2,
	firstDay: extra.firstDay ?? false,
});

describe("thresholds", () => {
	test("serious means eight games or more", () => {
		assert.isTrue(isSeriousInjury({ injury: { gamesRemaining: 8 } }));
		assert.isFalse(isSeriousInjury({ injury: { gamesRemaining: 7 } }));
	});

	test("a gain of 7 does not count and 8 does", () => {
		assert.isFalse(isOutperforming(60, 67));
		assert.isTrue(isOutperforming(60, 68));
		assert.isFalse(isOutperforming(60, 50));
	});
});

describe("injury watch", () => {
	test("a 10 game injury in week 2 adds one injury memory with the aftermath phrase", () => {
		const hurt = player(RECEIVED, { games: 10, type: "Torn ACL" });
		const out = resolveFollowUps(input(trade(), [hurt, player(SENT)]));
		assert.strictEqual(out.add.length, 1);
		const [added] = out.add;
		assert.strictEqual(added!.kind, "injuredAfterTrade");
		assert.strictEqual(added!.aftermath, "the torn ACL");
		assert.strictEqual(added!.valence, -0.4);
		assert.strictEqual(added!.intensity, 0.5);
		assert.deepEqual(added!.pids, [RECEIVED]);
		assert.strictEqual(added!.eventEid, 31);
		assert.strictEqual(added!.week, 2);
		assert.strictEqual(out.memory.follow!.weeksLeft, 0);
	});

	test("an injury with nothing sent ends the follow-up", () => {
		const hurt = player(RECEIVED, { games: 10, type: "Torn ACL" });
		const memory = trade({ follow: { weeksLeft: 3, sent: [] } });
		const out = resolveFollowUps(input(memory, [hurt]));
		assert.strictEqual(out.add.length, 1);
		assert.isUndefined(out.memory.follow);
	});

	test("a 3 game injury does not", () => {
		const hurt = player(RECEIVED, { games: 3, type: "Sprained Ankle" });
		const out = resolveFollowUps(input(trade(), [hurt]));
		assert.deepEqual(out.add, []);
		assert.strictEqual(out.memory.follow!.weeksLeft, INJURY_WATCH_WEEKS - 1);
	});

	test("after 4 quiet weeks the watch ends", () => {
		let memory = trade();
		for (let week = 0; week < INJURY_WATCH_WEEKS; week++) {
			const out = resolveFollowUps(input(memory, [player(RECEIVED)]));
			assert.deepEqual(out.add, []);
			memory = out.memory;
		}
		assert.strictEqual(memory.follow!.weeksLeft, 0);
		const late = resolveFollowUps(
			input(memory, [player(RECEIVED, { games: 12, type: "Torn ACL" })]),
		);
		assert.deepEqual(late.add, []);
	});

	test("with nothing sent, the follow-up disappears when the watch ends", () => {
		let memory = trade({ follow: { weeksLeft: 1, sent: [] } });
		memory = resolveFollowUps(input(memory, [player(RECEIVED)])).memory;
		assert.isUndefined(memory.follow);
	});

	test("a player traded onward is not blamed", () => {
		const gone = player(RECEIVED, { tid: 9, games: 12, type: "Torn ACL" });
		const out = resolveFollowUps(input(trade(), [gone]));
		assert.deepEqual(out.add, []);
	});

	test("a missing player is not blamed", () => {
		assert.deepEqual(resolveFollowUps(input(trade(), [])).add, []);
	});

	test("a memory without a follow-up is left alone", () => {
		const memory = trade();
		delete memory.follow;
		const out = resolveFollowUps(input(memory, []));
		assert.strictEqual(out.memory, memory);
		assert.deepEqual(out.add, []);
	});
});

describe("outperformance", () => {
	const better = player(SENT, { ovr: 70, tid: 9 });
	const later = { season: SEASON + 1, firstDay: true };

	test("outperformance is checked once, on the first regular-season day of a later season", () => {
		const out = resolveFollowUps(input(trade(), [better], later));
		assert.strictEqual(out.add.length, 1);
		const [added] = out.add;
		assert.strictEqual(added!.kind, "outperformedAfterTrade");
		assert.strictEqual(added!.valence, -0.3);
		assert.strictEqual(added!.intensity, 0.4);
		assert.deepEqual(added!.pids, [SENT]);
		assert.isUndefined(out.memory.follow);
		const again = resolveFollowUps(input(out.memory, [better], later));
		assert.deepEqual(again.add, []);
	});

	test("it is not checked in the same season or on other days", () => {
		const sameSeason = resolveFollowUps(
			input(trade(), [better], { firstDay: true }),
		);
		assert.deepEqual(sameSeason.add, []);
		const otherDay = resolveFollowUps(
			input(trade(), [better], { season: SEASON + 1, firstDay: false }),
		);
		assert.deepEqual(otherDay.add, []);
	});

	test("a gain of 7 adds nothing but still ends the follow-up", () => {
		const weaker = player(SENT, { ovr: 67 });
		const out = resolveFollowUps(input(trade(), [weaker], later));
		assert.deepEqual(out.add, []);
		assert.isUndefined(out.memory.follow);
	});

	test("a sent player who left the league counts as no outperformance", () => {
		const out = resolveFollowUps(input(trade(), [], later));
		assert.deepEqual(out.add, []);
		assert.isUndefined(out.memory.follow);
	});
});
