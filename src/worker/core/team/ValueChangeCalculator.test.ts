import { assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import type { DraftType } from "../../../common/types/gameAttributes.ts";
import { last } from "@fne/kernel";
import { mockIDBLeague, resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { ValueChangeCalculator } from "./ValueChangeCalculator.ts";
import playerGenerate from "../player/generate.ts";
import teamGenerate from "./generate.ts";

const NUM_TEAMS = 30;
const NUM_ROUNDS = 2;

// Two AI teams, for evaluating trades without any of the special logic for trading with the user
const TID = 15;
const TRADING_PARTNER_TID = 16;

// dpids[tid][round]
const dpids: number[][] = [];

beforeAll(async () => {
	resetG();
	g.setWithoutSavingToDB("playIn", true);

	// The values below are exact by construction, so the league must see players as they are
	g.setWithoutSavingToDB("godMode", true);
	const season = g.get("season");

	const players = [];

	// Higher tid means better team, so tid 0 is projected to be the worst team and tid 29 the best
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		for (let i = 0; i < 10; i++) {
			const p = playerGenerate(tid, 25, season - 5, true);
			last(p.ratings).ovr = 40 + tid;
			p.value = 40 + tid;
			players.push(p);
		}
	}

	// Draft prospects, with the biggest differences in value at the top of the draft
	for (let i = 0; i < NUM_TEAMS * NUM_ROUNDS + 10; i++) {
		const p = playerGenerate(PLAYER.UNDRAFTED, 19, season, false);
		p.value = 73.5 - 17.5 * Math.sqrt(i / 60);
		players.push(p);
	}

	await resetCache({
		players,
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
	idb.league = mockIDBLeague();
	local.playerOvrMeanStdStale = true;

	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		dpids[tid] = [];
		for (let round = 1; round <= NUM_ROUNDS; round++) {
			dpids[tid]![round] = await idb.cache.draftPicks.add({
				tid,
				originalTid: tid,
				round,
				pick: 0,
				season,
			});
		}
	}
});

// Value to an AI team of getting the draft pick of each team for free
const getPickValues = async (draftType: DraftType, round: number) => {
	g.setWithoutSavingToDB("draftType", draftType);

	const valueChangeCalculator = new ValueChangeCalculator();

	const values = [];
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		values.push(
			await valueChangeCalculator.evaluate({
				tid: TID,
				pidsAdd: [],
				pidsRemove: [],
				dpidsAdd: [dpids[tid]![round]!],
				dpidsRemove: [],
				tradingPartnerTid: TRADING_PARTNER_TID,
			}),
		);
	}

	return values;
};

// tid 0 is skipped in these tests because that's the user's team, and its picks are valued differently

const assertAllEqual = (values: number[]) => {
	for (const value of values.slice(1)) {
		assert.closeTo(value, values[1]!, 1e-6);
	}
};

describe("first round", () => {
	test("same inputs give the same output", async () => {
		const values = await getPickValues("nba2019", 1);
		const values2 = await getPickValues("nba2019", 1);
		assert.deepStrictEqual(values, values2);
	});
});

describe("second round", () => {
	test("all picks have the same value in random", async () => {
		const values = await getPickValues("random", 2);
		assertAllEqual(values);
	});
});

describe("trading with the user", () => {
	// How much does an AI team value its own first round pick, when trading it to another team?

	test("in a random draft, all picks are worth the same even when trading with the user", async () => {
		g.setWithoutSavingToDB("draftType", "random");
		const userTid = g.get("userTid");

		const evaluate = async (
			tid: number,
			tradingPartnerTid: number,
			dpidsAdd: number[],
			dpidsRemove: number[],
		) => {
			const dv = await new ValueChangeCalculator().evaluate({
				tid,
				pidsAdd: [],
				pidsRemove: [],
				dpidsAdd,
				dpidsRemove,
				tradingPartnerTid,
			});
			return Math.abs(dv);
		};

		// A bad team and a good team, with the same strategy so they value picks the same
		const tidBad = 2;
		const tidGood = 27;
		for (const tid of [tidBad, tidGood]) {
			const t = (await idb.cache.teams.get(tid))!;
			t.strategy = "rebuilding";
			await idb.cache.teams.put(t);
		}

		const badWithAi = await evaluate(
			tidBad,
			TRADING_PARTNER_TID,
			[],
			[dpids[tidBad]![1]!],
		);
		const badWithUser = await evaluate(
			tidBad,
			userTid,
			[],
			[dpids[tidBad]![1]!],
		);
		const goodWithUser = await evaluate(
			tidGood,
			userTid,
			[],
			[dpids[tidGood]![1]!],
		);
		const badGetsUserPick = await evaluate(
			tidBad,
			userTid,
			[dpids[userTid]![1]!],
			[],
		);

		assert.closeTo(badWithUser, badWithAi, 1e-6);
		assert.closeTo(goodWithUser, badWithAi, 1e-6);
		assert.closeTo(badGetsUserPick, badWithAi, 1e-6);
	});
});
