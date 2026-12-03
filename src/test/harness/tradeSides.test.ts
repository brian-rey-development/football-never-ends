import { assert, describe, test } from "vitest";
import { PHASE } from "../../common/constants.ts";
import type { Phase } from "../../common/types/phase.ts";
import {
	toTradeSides,
	type FirstsLedger,
	type TradeEvent,
} from "./tradeSides.ts";

const SEASON = 2030;
const BUYER = 4;
const SELLER = 5;
const VETERAN_PID = 10;
const ROOKIE_PID = 11;
const BORN = new Map([
	[VETERAN_PID, SEASON - 27],
	[ROOKIE_PID, SEASON - 26],
]);

const player = (pid: number) => ({
	pid,
	name: `Player ${pid}`,
	contract: { amount: 1000, exp: SEASON + 1 },
	ratingsIndex: 0,
	statsIndex: 0,
});

const pick = (
	dpid: number,
	originalTid: number,
	round = 1,
	season = SEASON + 1,
) => ({
	dpid,
	season,
	round,
	originalTid,
});

type Assets = NonNullable<TradeEvent["teams"]>[number]["assets"];

// teams[k].assets is what tids[k] received
const trade = (
	buyerGets: Assets,
	sellerGets: Assets,
	phase: Phase = PHASE.REGULAR_SEASON,
): TradeEvent => ({
	eid: 1,
	type: "trade",
	pids: [],
	dpids: [],
	tids: [BUYER, SELLER],
	season: SEASON,
	phase,
	teams: [{ assets: buyerGets }, { assets: sellerGets }],
});

describe("toTradeSides", () => {
	test("each side is what that team gave up", () => {
		const event = trade(
			[player(VETERAN_PID)],
			[pick(1, BUYER), pick(2, BUYER, 3), player(ROOKIE_PID)],
		);
		assert.deepStrictEqual(toTradeSides(event, BORN, new Map()), {
			phase: PHASE.REGULAR_SEASON,
			sent: [
				{ firsts: 1, vets: 0, owedAfter: 1 },
				{ firsts: 0, vets: 1, owedAfter: 0 },
			],
		});
	});

	test("firsts owed add up over the trades of a league", () => {
		const ledger: FirstsLedger = new Map();
		toTradeSides(trade([], [pick(1, BUYER)]), BORN, ledger);
		const second = toTradeSides(
			trade([], [pick(2, BUYER, 1, SEASON + 2)]),
			BORN,
			ledger,
		);
		assert.strictEqual(second.sent?.[0].owedAfter, 2);
	});

	test("a first that comes home is no longer owed", () => {
		const ledger: FirstsLedger = new Map();
		toTradeSides(trade([], [pick(1, BUYER)]), BORN, ledger);
		const back = toTradeSides(trade([pick(1, BUYER)], []), BORN, ledger);
		assert.strictEqual(back.sent?.[0].owedAfter, 0);
	});

	test("passing on another team's first is not a debt", () => {
		const event = trade([], [pick(1, 9)]);
		const sides = toTradeSides(event, BORN, new Map());
		assert.strictEqual(sides.sent?.[0].firsts, 1);
		assert.strictEqual(sides.sent?.[0].owedAfter, 0);
	});

	test("a pick already used in the draft is not owed any more", () => {
		const ledger: FirstsLedger = new Map();
		toTradeSides(trade([], [pick(1, BUYER, 1, SEASON)]), BORN, ledger);
		const later = toTradeSides(
			trade([player(VETERAN_PID)], [], PHASE.FREE_AGENCY),
			BORN,
			ledger,
		);
		assert.strictEqual(later.sent?.[0].owedAfter, 0);
	});

	test("a legacy event with no teams gets no sides", () => {
		const { teams: _teams, phase: _phase, ...legacy } = trade([], []);
		assert.deepStrictEqual(toTradeSides(legacy, BORN, new Map()), {});
	});
});
