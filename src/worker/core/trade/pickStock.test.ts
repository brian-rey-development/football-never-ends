import "fake-indexeddb/auto";
import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import { cleanup, createSimLeague } from "../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../test/timeouts.ts";
import connectMeta from "../../db/connectMeta.ts";
import { idb } from "../../db/idb.ts";
import { SafeIdb } from "../../db/SafeIdb.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import makeItWork from "./makeItWork.ts";
import { lockedAiFirsts, pickStockOffender } from "./pickStock.ts";
import { MAX_FUTURE_FIRSTS_OWED } from "./tradeIntent.ts";
import create from "./create.ts";
import propose from "./propose.ts";
import summary from "./summary.ts";

const USER_TID = 0;
const AI_TID = 5;
const CREDITOR_TID = 3;
const FIRST_ROUND = 1;
const USER_PLAYERS_OFFERED = 3;

let original: DraftPick[] = [];

const ownFirsts = async (tid: number) =>
	(await idb.cache.draftPicks.getAll())
		.filter((dp) => dp.round === FIRST_ROUND && dp.originalTid === tid)
		.map((dp) => dp.dpid);

const side = (tid: number, dpids: number[] = [], pids: number[] = []) => ({
	tid,
	pids,
	pidsExcluded: [],
	dpids,
	dpidsExcluded: [],
});

const deal = (userDpids: number[], aiDpids: number[]): TradeTeams => [
	side(USER_TID, userDpids),
	side(AI_TID, aiDpids),
];

const oweTheLimit = async (tid: number) => {
	for (const dpid of (await ownFirsts(tid)).slice(0, MAX_FUTURE_FIRSTS_OWED)) {
		const dp = (await idb.cache.draftPicks.get(dpid))!;
		await idb.cache.draftPicks.put({ ...dp, tid: CREDITOR_TID });
	}
};

const bestPlayers = async (tid: number, count: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", tid))
		.toSorted((a, b) => b.valueNoPot - a.valueNoPot)
		.slice(0, count)
		.map((p) => p.pid);

beforeAll(async () => {
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	await createSimLeague("PickStock");
	original = await idb.cache.draftPicks.getAll();
}, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

beforeEach(async () => {
	for (const dp of original) {
		await idb.cache.draftPicks.put(dp);
	}
});

describe("the pick stock rule in trades with the user", () => {
	test("an AI team may send the user as many firsts as the limit", async () => {
		const firsts = (await ownFirsts(AI_TID)).slice(0, MAX_FUTURE_FIRSTS_OWED);
		assert.isUndefined(await pickStockOffender(deal([], firsts)));
	});

	test("an AI team may not send the user one first more", async () => {
		const firsts = await ownFirsts(AI_TID);
		assert.isAbove(firsts.length, MAX_FUTURE_FIRSTS_OWED);
		assert.strictEqual(await pickStockOffender(deal([], firsts)), 1);
	});

	test("the user may send away every first he has", async () => {
		const firsts = await ownFirsts(USER_TID);
		assert.isUndefined(await pickStockOffender(deal(firsts, [])));
	});

	test("the summary warns and the proposal is turned down", async () => {
		const firsts = await ownFirsts(AI_TID);
		const teams = deal([], firsts);
		const { warning } = await summary(teams, { withOvr: false });
		assert.include(warning, "first round picks");
		await create(teams);
		const answer = await propose();
		assert.isFalse(answer.accepted);
		assert.deepStrictEqual(await ownFirsts(AI_TID), firsts);
		const kept = await idb.cache.draftPicks.getAll();
		assert.isTrue(
			kept
				.filter((dp) => firsts.includes(dp.dpid))
				.every((dp) => dp.tid === AI_TID),
		);
	});

	test("a team at the limit has its remaining firsts locked, and the user's are never locked", async () => {
		await oweTheLimit(AI_TID);
		await oweTheLimit(USER_TID);
		const locked = await lockedAiFirsts(deal([], []));
		const left = (await ownFirsts(AI_TID)).slice(MAX_FUTURE_FIRSTS_OWED);
		assert.deepStrictEqual([...locked].toSorted(), left.toSorted());
	});

	test("an AI team asked to balance an offer never adds a locked first", async () => {
		await oweTheLimit(AI_TID);
		const locked = await lockedAiFirsts(deal([], []));
		const aiPlayers = await idb.cache.players.indexGetAll(
			"playersByTid",
			AI_TID,
		);
		const aiPicks = await idb.cache.draftPicks.indexGetAll(
			"draftPicksByTid",
			AI_TID,
		);
		const teams: TradeTeams = [
			side(USER_TID, [], await bestPlayers(USER_TID, USER_PLAYERS_OFFERED)),
			{
				...side(AI_TID),
				pidsExcluded: aiPlayers.map((p) => p.pid),
				dpidsExcluded: aiPicks
					.filter((dp) => !locked.has(dp.dpid))
					.map((dp) => dp.dpid),
			},
		];
		const offer = await makeItWork(teams, {
			holdUserConstant: true,
			valueChangeCalculator: new ValueChangeCalculator(),
		});
		assert.lengthOf(offer?.[1].dpids ?? [], 0);
	});
});
