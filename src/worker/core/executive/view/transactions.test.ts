import { assert, beforeEach, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type {
	EventBBGM,
	EventBBGMWithoutKey,
} from "../../../../common/types/events.ts";
import type { ExecutiveTenure } from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { Player } from "../../../../common/types/player.ts";
import {
	KIT_SEASON,
	kitOtherTid,
	kitSigningEvent,
	kitTradeEvent,
	makeKitPlayer,
	markAt,
} from "../testing/evidenceKit.ts";
import { resetG } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import { transactionRows } from "./transactions.ts";

const TID = 1;
const TENURE: ExecutiveTenure[] = [
	{ tid: TID, start: markAt(KIT_SEASON - 2, PHASE.PRESEASON) },
];

const withEid = (events: EventBBGMWithoutKey[]) =>
	events.map((event, i) => ({ ...event, eid: i + 1 }) as EventBBGM);

const mapOf = (players: Player[]) => new Map(players.map((p) => [p.pid, p]));

const rows = (
	events: EventBBGMWithoutKey[],
	players: Player[],
	extra: { limit?: number; tenures?: ExecutiveTenure[] } = {},
) =>
	transactionRows({
		tenures: extra.tenures ?? TENURE,
		tid: TID,
		events: withEid(events),
		players: mapOf(players),
		limit: extra.limit ?? 50,
	});

const firstRow = (...args: Parameters<typeof rows>) => {
	const [row] = rows(...args);
	if (!row) {
		throw new Error("expected a row");
	}
	return row;
};

const draftEvent = (pid: number, tid = TID, season = KIT_SEASON) =>
	({
		type: "draft",
		text: "A pick",
		pids: [pid],
		tids: [tid],
		season,
	}) as EventBBGMWithoutKey;

const signing = (
	p: Player,
	type: "freeAgent" | "reSigned",
	phase: Phase,
	exp: number,
) =>
	({
		...kitSigningEvent(TID, p, KIT_SEASON, phase),
		type,
		contract: { amount: 1000, exp },
	}) as EventBBGMWithoutKey;

describe("transactionRows", () => {
	beforeEach(() => {
		resetG();
		g.setWithoutSavingToDB("season", KIT_SEASON);
	});

	test("a trade shows what the GM received and what he sent", () => {
		const got = makeKitPlayer({ pid: 1, tid: TID, age: 24, pos: "QB" });
		const gave = makeKitPlayer({
			pid: 2,
			tid: kitOtherTid,
			age: 30,
			pos: "WR",
		});
		const row = firstRow(
			[kitTradeEvent([kitOtherTid, TID], [got], [gave])],
			[got, gave],
		);
		assert.strictEqual(row.kind, "trade");
		if (row.kind !== "trade") {
			return;
		}
		assert.deepStrictEqual(
			row.received.map((a) => a.kind === "player" && [a.pid, a.age, a.pos]),
			[[1, 24, "QB"]],
		);
		assert.deepStrictEqual(
			row.sent.map((a) => a.kind === "player" && [a.pid, a.age, a.pos]),
			[[2, 30, "WR"]],
		);
	});

	test("draft picks in a trade keep round and season", () => {
		const event = kitTradeEvent([kitOtherTid, TID], [], []);
		const teams = (event as { teams: { assets: unknown[] }[] }).teams;
		teams[1]!.assets.push({
			dpid: 4,
			season: "fantasy",
			round: 2,
			originalTid: TID,
		});
		const row = firstRow([event], []);
		if (row.kind !== "trade") {
			throw new Error("expected a trade");
		}
		assert.deepStrictEqual(row.received, [
			{ kind: "pick", season: "fantasy", round: 2 },
		]);
	});

	test("a re-signing is absent and a free agent signing shows the contract years", () => {
		const fa = makeKitPlayer({ pid: 1, tid: TID, age: 27 });
		const re = makeKitPlayer({ pid: 2, tid: TID, age: 29 });
		const result = rows(
			[
				signing(fa, "freeAgent", PHASE.FREE_AGENCY, KIT_SEASON + 3),
				signing(re, "reSigned", PHASE.RESIGN_PLAYERS, KIT_SEASON + 2),
			],
			[fa, re],
		);
		assert.strictEqual(result.length, 1);
		const row = result[0]!;
		if (row.kind !== "signing") {
			throw new Error("expected a signing");
		}
		assert.strictEqual(row.years, 3);
		assert.strictEqual(row.age, 27);
		assert.strictEqual(row.name, `${fa.firstName} ${fa.lastName}`);
	});

	test("an in season signing counts the current season", () => {
		const fa = makeKitPlayer({ pid: 1, tid: TID });
		const row = firstRow(
			[signing(fa, "freeAgent", PHASE.REGULAR_SEASON, KIT_SEASON + 1)],
			[fa],
		);
		if (row.kind !== "signing") {
			throw new Error("expected a signing");
		}
		assert.strictEqual(row.years, 2);
	});

	test("a draft pick shows round and pick from the player", () => {
		const p = makeKitPlayer({ pid: 1, tid: TID, pos: "CB" });
		p.draft = { ...p.draft, round: 2, pick: 5, year: KIT_SEASON, tid: TID };
		const row = firstRow([draftEvent(1)], [p]);
		assert.deepStrictEqual(
			{ ...row, eid: undefined },
			{
				kind: "draft",
				eid: undefined,
				season: KIT_SEASON,
				pid: 1,
				name: `${p.firstName} ${p.lastName}`,
				pos: "CB",
				round: 2,
				pick: 5,
			},
		);
	});

	test("a deleted player still shows the stored name in a trade", () => {
		const gone = makeKitPlayer({ pid: 9, tid: TID });
		const event = kitTradeEvent([kitOtherTid, TID], [gone], []);
		const row = firstRow([event], []);
		if (row.kind !== "trade") {
			throw new Error("expected a trade");
		}
		const [asset] = row.received;
		assert.strictEqual(asset!.kind, "player");
		assert.strictEqual(
			asset!.kind === "player" && asset!.name,
			`${gone.firstName} ${gone.lastName}`,
		);
	});

	test("events outside the tenure and other teams are absent", () => {
		const p = makeKitPlayer({ pid: 1, tid: TID });
		const old = kitTradeEvent([kitOtherTid, TID], [p], [], KIT_SEASON - 5);
		const elsewhere = kitTradeEvent([kitOtherTid, 7], [p], []);
		assert.deepStrictEqual(rows([old, elsewhere, draftEvent(1, 7)], [p]), []);
	});

	test("rows are newest first and limit truncates after sorting", () => {
		const a = makeKitPlayer({ pid: 1, tid: TID });
		const events = [1, 2, 3].map(() =>
			kitTradeEvent([kitOtherTid, TID], [a], []),
		);
		const result = rows(events, [a], { limit: 2 });
		assert.deepStrictEqual(
			result.map((r) => r.eid),
			[3, 2],
		);
	});

	test("no row carries a value, trait or valuation field", () => {
		const a = makeKitPlayer({ pid: 1, tid: TID });
		const row = firstRow([kitTradeEvent([kitOtherTid, TID], [a], [])], [a]);
		assert.deepStrictEqual(Object.keys(row).toSorted(), [
			"eid",
			"kind",
			"partnerTid",
			"phase",
			"received",
			"season",
			"sent",
		]);
		const asset = (row as { received: object[] }).received[0]!;
		assert.deepStrictEqual(Object.keys(asset).toSorted(), [
			"age",
			"kind",
			"name",
			"pid",
			"pos",
		]);
	});
});
