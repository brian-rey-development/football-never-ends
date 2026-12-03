import { assert, describe, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import {
	askPickShare,
	ASK_PICK_SHARE,
	askWeight,
	availability,
	breaksPickStock,
	CROSS_SHARE,
	crossShare,
	firstsOwed,
	HOLD_SHARPNESS,
	isFuturePick,
	lockedFirsts,
	offerThresholds,
	offerWeight,
	partnerWeights,
	pickFlow,
	pickLean,
	playerFlow,
	playerLean,
	sellPickWeight,
	sellPlayerWeight,
	wantPickWeight,
	wantPlayerWeight,
	type IntentTeam,
} from "./tradeIntent.ts";

const CONTENDER: IntentTeam = { strategy: "contending" };
const REBUILDER: IntentTeam = { strategy: "rebuilding" };
const SEASON = 2030;
const VETERAN_AGE = 30;
const ROOKIE_AGE = 21;
const TOLERANCE = 1e-12;
const TEAM_A = 3;
const TEAM_B = 7;

const first = (dpid: number, originalTid: number, tid = originalTid) => ({
	dpid,
	tid,
	originalTid,
	round: 1,
});

const side = (tid: number, dpids: number[]): TradeTeams[number] => ({
	tid,
	dpids,
	dpidsExcluded: [],
	pids: [],
	pidsExcluded: [],
});

const deal = (aSends: number[], bSends: number[] = []): TradeTeams => [
	side(TEAM_A, aSends),
	side(TEAM_B, bSends),
];

describe("what a team sells and what it goes after", () => {
	test("a contender sells future picks and a rebuilder goes after them", () => {
		const contender = pickLean(CONTENDER, true);
		const rebuilder = pickLean(REBUILDER, true);
		assert.isAbove(sellPickWeight(contender), 1);
		assert.isBelow(wantPickWeight(contender), 1);
		assert.isBelow(sellPickWeight(rebuilder), 1);
		assert.isAbove(wantPickWeight(rebuilder), 1);
	});

	test("a rebuilder sells its veterans and keeps its young players", () => {
		assert.isAbove(sellPlayerWeight(playerLean(REBUILDER, VETERAN_AGE)), 1);
		assert.isBelow(sellPlayerWeight(playerLean(REBUILDER, ROOKIE_AGE)), 1);
		assert.isAbove(wantPlayerWeight(playerLean(REBUILDER, ROOKIE_AGE)), 1);
	});

	test("a contender goes after veterans over young players", () => {
		const veteran = wantPlayerWeight(playerLean(CONTENDER, VETERAN_AGE));
		const rookie = wantPlayerWeight(playerLean(CONTENDER, ROOKIE_AGE));
		assert.strictEqual(veteran, 1);
		assert.isBelow(rookie, veteran);
	});

	test("a team with no strategy has no lean at all", () => {
		const neither: IntentTeam = { strategy: "neither" as never };
		assert.strictEqual(pickLean(neither, true), 1);
		assert.strictEqual(playerLean(neither, VETERAN_AGE), 1);
	});

	test("a GM who values picks more is slower to sell them", () => {
		const hoarder: IntentTeam = {
			strategy: "contending",
			knobs: { strategyWeight: 1, pickValueMultiplier: 1.2 },
		};
		assert.isBelow(
			sellPickWeight(pickLean(hoarder, true)),
			sellPickWeight(pickLean(CONTENDER, true)),
		);
	});

	test("a win-now GM pushes a contender further from future picks", () => {
		const urgent: IntentTeam = {
			strategy: "contending",
			knobs: { strategyWeight: 1.5, pickValueMultiplier: 1 },
		};
		assert.isAbove(
			sellPickWeight(pickLean(urgent, true)),
			sellPickWeight(pickLean(CONTENDER, true)),
		);
	});

	test("centered knobs are the same team as no GM", () => {
		const centered: IntentTeam = {
			strategy: "rebuilding",
			knobs: { strategyWeight: 1, pickValueMultiplier: 1 },
		};
		assert.strictEqual(pickLean(centered, true), pickLean(REBUILDER, true));
		assert.strictEqual(
			playerLean(centered, VETERAN_AGE),
			playerLean(REBUILDER, VETERAN_AGE),
		);
	});
});

describe("draws", () => {
	test("a pick weight of 1 gives back the engine's thresholds", () => {
		const { playerOnly, pickOnly } = offerThresholds(1);
		assert.closeTo(playerOnly, 0.7, TOLERANCE);
		assert.closeTo(pickOnly, 0.85, TOLERANCE);
		assert.closeTo(askPickShare(1), ASK_PICK_SHARE, TOLERANCE);
	});

	test("a team that sells picks offers them more often", () => {
		const seller = offerThresholds(sellPickWeight(pickLean(CONTENDER, true)));
		const keeper = offerThresholds(sellPickWeight(pickLean(REBUILDER, true)));
		assert.isBelow(seller.playerOnly, 0.7);
		assert.isAbove(keeper.playerOnly, 0.7);
		assert.isAbove(seller.pickOnly, seller.playerOnly);
		assert.isBelow(seller.pickOnly, 1);
	});

	test("a rebuilder asks for a pick more often than a contender", () => {
		const rebuilder = askPickShare(wantPickWeight(pickLean(REBUILDER, true)));
		const contender = askPickShare(wantPickWeight(pickLean(CONTENDER, true)));
		assert.isAbove(rebuilder, ASK_PICK_SHARE);
		assert.isBelow(contender, ASK_PICK_SHARE);
	});

	test("a lone strategy has nobody across and weighs every partner the same", () => {
		const weights = partnerWeights(REBUILDER, [
			REBUILDER,
			REBUILDER,
			REBUILDER,
		]);
		assert.deepStrictEqual(weights, [1 / 3, 1 / 3, 1 / 3]);
	});

	test("the side with fewer teams looks across nine times in ten", () => {
		const others = [CONTENDER, CONTENDER, CONTENDER, CONTENDER, REBUILDER];
		const weights = partnerWeights(REBUILDER, others);
		const across = weights.slice(0, 4).reduce((a, b) => a + b, 0);
		assert.closeTo(across, CROSS_SHARE, TOLERANCE);
		assert.closeTo(weights[4]!, 1 - CROSS_SHARE, TOLERANCE);
	});

	test("the side with more teams looks across only as often as there are partners", () => {
		assert.closeTo(crossShare(5, 2), (CROSS_SHARE * 2) / 6, TOLERANCE);
		assert.closeTo(crossShare(1, 4), CROSS_SHARE, TOLERANCE);
		assert.strictEqual(crossShare(3, 0), 0);
	});

	test("no team becomes the hub when its strategy is rare", () => {
		const league = [
			...Array.from({ length: 28 }, () => CONTENDER),
			...Array.from({ length: 4 }, () => REBUILDER),
		];
		const approached = league.map(() => 0);
		league.forEach((own, i) => {
			const others = league.filter((_, j) => j !== i);
			partnerWeights(own, others).forEach((weight, k) => {
				approached[k < i ? k : k + 1]! += weight;
			});
		});
		assert.isBelow(Math.max(...approached) / Math.min(...approached), 1.2);
	});

	test("a team alone in its strategy can only look across", () => {
		const weights = partnerWeights(REBUILDER, [CONTENDER, CONTENDER]);
		assert.deepStrictEqual(weights, [0.5, 0.5]);
	});

	test("an asset is free to move only when both sides lean that way", () => {
		assert.strictEqual(availability({ sell: 2, want: 3 }), 1);
		assert.strictEqual(
			availability({ sell: 0.5, want: 3 }),
			0.5 ** HOLD_SHARPNESS,
		);
		assert.strictEqual(
			availability({ sell: 0.5, want: 0.5 }),
			0.25 ** HOLD_SHARPNESS,
		);
	});

	test("the team that opens follows its lean and the other can only hold back", () => {
		assert.strictEqual(offerWeight({ sell: 4, want: 3 }), 4);
		assert.strictEqual(offerWeight({ sell: 4, want: 0.5 }), 2);
		assert.strictEqual(askWeight({ sell: 3, want: 4 }), 4);
		assert.strictEqual(askWeight({ sell: 0.5, want: 4 }), 2);
	});

	test("a future pick flows from a contender to a rebuilder and not back", () => {
		const down = pickFlow(CONTENDER, REBUILDER, true);
		const up = pickFlow(REBUILDER, CONTENDER, true);
		const level = pickFlow(REBUILDER, REBUILDER, true);
		assert.strictEqual(availability(down), 1);
		assert.isBelow(availability(up), availability(level));
		assert.isBelow(availability(level), availability(down));
		assert.isAbove(offerWeight(down), 2 * offerWeight(level));
		assert.isAbove(askWeight(down), 2 * askWeight(level));
	});

	test("a veteran flows from a rebuilder to a contender and not back", () => {
		const up = playerFlow(REBUILDER, CONTENDER, VETERAN_AGE);
		const down = playerFlow(CONTENDER, REBUILDER, VETERAN_AGE);
		assert.strictEqual(availability(up), 1);
		assert.isBelow(availability(down), 0.5);
		assert.isAbove(offerWeight(up), 2 * offerWeight(down));
	});

	test("this season's pick stops being a future pick once the playoffs end", () => {
		assert.isTrue(isFuturePick({ season: SEASON }, SEASON, PHASE.PLAYOFFS));
		assert.isFalse(
			isFuturePick({ season: SEASON }, SEASON, PHASE.DRAFT_LOTTERY),
		);
		assert.isTrue(
			isFuturePick({ season: SEASON + 1 }, SEASON, PHASE.DRAFT_LOTTERY),
		);
	});
});

describe("pick stock", () => {
	test("counts only a team's own firsts that another team holds", () => {
		const picks = [
			first(1, TEAM_A, TEAM_B),
			first(2, TEAM_A),
			first(3, TEAM_B, TEAM_A),
			{ ...first(4, TEAM_A, TEAM_B), round: 2 },
		];
		assert.strictEqual(firstsOwed(picks, TEAM_A), 1);
		assert.strictEqual(firstsOwed(picks, TEAM_B), 1);
	});

	test("a team may trade up to the limit and not past it", () => {
		const picks = [first(1, TEAM_A), first(2, TEAM_A), first(3, TEAM_A)];
		assert.isFalse(breaksPickStock(picks, deal([1, 2])));
		assert.isTrue(breaksPickStock(picks, deal([1, 2, 3])));
	});

	test("the limit counts firsts already owed", () => {
		const picks = [
			first(1, TEAM_A, TEAM_B),
			first(2, TEAM_A, TEAM_B),
			first(3, TEAM_A),
		];
		assert.isTrue(breaksPickStock(picks, deal([3])));
		assert.deepStrictEqual(lockedFirsts(picks, TEAM_A), [3]);
		assert.deepStrictEqual(lockedFirsts(picks, TEAM_B), []);
	});

	test("another team's first can always be passed on", () => {
		const picks = [
			first(1, TEAM_A, TEAM_B),
			first(2, TEAM_A, TEAM_B),
			first(3, TEAM_B, TEAM_A),
		];
		assert.isFalse(breaksPickStock(picks, deal([3])));
	});

	test("getting an own first back never breaks the rule", () => {
		const picks = [
			first(1, TEAM_A, TEAM_B),
			first(2, TEAM_A, TEAM_B),
			first(3, TEAM_A, TEAM_B),
		];
		assert.isFalse(breaksPickStock(picks, deal([], [1])));
	});

	test("a team over the limit in an old league may still trade other assets", () => {
		const picks = [
			first(1, TEAM_A, TEAM_B),
			first(2, TEAM_A, TEAM_B),
			first(3, TEAM_A, TEAM_B),
			{ ...first(4, TEAM_A), round: 3 },
		];
		assert.isFalse(breaksPickStock(picks, deal([4])));
	});
});
