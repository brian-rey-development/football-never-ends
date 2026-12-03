import { afterEach, assert, beforeEach, describe, test } from "vitest";
import { PHASE } from "../../../../../common/constants.ts";
import type {
	EventBBGM,
	EventBBGMWithoutKey,
} from "../../../../../common/types/events.ts";
import type {
	Executive,
	ExecutiveTenure,
	TenureMark,
} from "../../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../../common/types/phase.ts";
import type { Player } from "../../../../../common/types/player.ts";
import {
	mockIDBLeague,
	resetCache,
	resetG,
} from "../../../../../test/helpers.ts";
import { idb } from "../../../../db/idb.ts";
import g from "../../../../util/g.ts";
import { createContract } from "../../../contract/index.ts";
import { NEUTRAL_TRAITS } from "../../kernel/traits.ts";
import { computeEvidence } from "./roster.ts";
import { loadEvidenceInput } from "./load.ts";
import type { EvidenceInput } from "../../../../../common/executiveEvidenceTypes.ts";
import generate from "../../../player/generate.ts";

const SEASON = 2016;
const TID = 1;
const OTHER_TID = 0;
const SALARY_CAP = 200_000;

const at = (season: number, phase: Phase): TenureMark => ({ season, phase });
const START = at(SEASON - 1, PHASE.PRESEASON);

const makeGm = (eid: number, tenures: ExecutiveTenure[]): Executive => ({
	eid,
	role: "gm",
	firstName: "Test",
	lastName: `Gm${eid}`,
	gender: "male",
	born: { year: 1970 },
	background: "analytics",
	archetype: "gambler",
	traits: NEUTRAL_TRAITS,
	voice: {
		sentenceParts: 1,
		formality: 0.5,
		bluntness: 0.5,
		tics: [],
		ticRate: 0.25,
	},
	tenures,
	memories: [],
	quotes: [],
});

const gm = makeGm(1, [{ tid: TID, start: START }]);

type Transaction = NonNullable<Player["transactions"]>[number];

type PlayerOptions = {
	pid: number;
	tid?: number;
	age?: number;
	pos?: string;
	amount?: number;
	exp?: number;
	transactions?: Transaction[];
};

const makePlayer = ({
	pid,
	tid = TID,
	age = 25,
	pos = "WR",
	amount = 10_000,
	exp = SEASON + 1,
	transactions,
}: PlayerOptions): Player => {
	const p = generate(tid, age, SEASON - 3, true);
	p.ratings.at(-1)!.pos = pos;
	delete p.contractDemand;
	p.contracts = [
		createContract({
			contract: { amount, exp },
			start: SEASON,
			type: "unknown",
		}),
	];
	p.transactions = transactions;
	return { ...p, pid };
};

const draftTx = (season: number, tid = TID): Transaction => ({
	season,
	phase: PHASE.DRAFT,
	tid,
	type: "draft",
	pickNum: 1,
});

const tradeTx = (season: number, phase: Phase, tid = TID): Transaction => ({
	season,
	phase,
	tid,
	type: "trade",
	fromTid: OTHER_TID,
});

const freeAgentTx = (
	season: number,
	phase: Phase,
	eid?: number,
): Transaction => ({
	season,
	phase,
	tid: TID,
	type: "freeAgent",
	...(eid === undefined ? {} : { eid }),
});

let nextEid = 100;

const receivedAges = (input: EvidenceInput) =>
	input.trades.flatMap((trade) =>
		trade.received.flatMap((asset) =>
			asset.kind === "player" ? [asset.age] : [],
		),
	);

const tradeEvent = (
	received: Player[],
	sent: Player[],
	season = SEASON,
	phase: Phase | null = PHASE.REGULAR_SEASON,
): EventBBGMWithoutKey => {
	const asset = (p: Player) => ({
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		contract: { amount: 1, exp: SEASON },
		ratingsIndex: p.ratings.length - 1,
		statsIndex: 0,
	});
	return {
		type: "trade",
		pids: [...received, ...sent].map((p) => p.pid),
		dpids: [],
		tids: [OTHER_TID, TID],
		season,
		...(phase === null ? {} : { phase }),
		teams: [{ assets: sent.map(asset) }, { assets: received.map(asset) }],
	} as EventBBGMWithoutKey;
};

const signingEvent = (
	p: Player,
	season: number,
	phase: Phase,
): EventBBGMWithoutKey => ({
	type: "freeAgent",
	pids: [p.pid],
	tids: [TID],
	season,
	phase,
	contract: { amount: 5000, exp: season + 2 },
});

const draftEvent = (
	pid: number,
	tid = TID,
	season = SEASON,
): EventBBGMWithoutKey => ({
	type: "draft",
	text: "A pick",
	pids: [pid],
	tids: [tid],
	season,
});

const setup = async (players: Player[], events: EventBBGMWithoutKey[]) => {
	await resetCache({ players });
	for (const event of events) {
		await idb.cache.events.add({ ...event, eid: nextEid++ } as EventBBGM);
	}
};

beforeEach(() => {
	resetG();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("salaryCap", SALARY_CAP);
	idb.league = mockIDBLeague();
});

afterEach(() => {
	idb.league = undefined as never;
});

describe("loadEvidenceInput", () => {
	test("loadEvidenceInput reads the received side correctly", async () => {
		const wr = makePlayer({ pid: 10, tid: TID, age: 28, pos: "WR" });
		await setup([wr], [tradeEvent([wr], [])]);

		const forReceiver = await loadEvidenceInput(gm, TID);
		assert.strictEqual(forReceiver.trades.length, 1);
		assert.deepStrictEqual(forReceiver.trades[0]!.received, [
			{ kind: "player", pid: 10, age: 28, pos: "WR" },
		]);
		assert.deepStrictEqual(forReceiver.trades[0]!.sent, []);

		const sender = makeGm(2, [{ tid: OTHER_TID, start: START }]);
		const forSender = await loadEvidenceInput(sender, OTHER_TID);
		assert.deepStrictEqual(forSender.trades[0]!.received, []);
		assert.deepStrictEqual(forSender.trades[0]!.sent, [
			{ kind: "player", pid: 10, age: 28, pos: "WR" },
		]);
	});

	test("draft picks in a trade keep their round and season", async () => {
		const event = tradeEvent([], []);
		const base = event as unknown as {
			teams: [{ assets: unknown[] }, { assets: unknown[] }];
		};
		base.teams[0].assets.push({
			dpid: 5,
			season: 2017,
			round: 1,
			originalTid: OTHER_TID,
		});
		base.teams[1].assets.push({
			dpid: 6,
			season: "fantasy",
			round: 3,
			originalTid: TID,
		});
		await setup([], [event]);

		const [trade] = (await loadEvidenceInput(gm, TID)).trades;
		assert.deepStrictEqual(trade!.sent, [
			{ kind: "pick", season: 2017, round: 1 },
		]);
		assert.deepStrictEqual(trade!.received, [
			{ kind: "pick", season: SEASON, round: 3 },
		]);
	});

	test("a mid-season handover splits the trades by phase", async () => {
		const early = makePlayer({ pid: 10, age: 24 });
		const late = makePlayer({ pid: 11, age: 31 });
		await setup(
			[early, late],
			[
				tradeEvent([early], [], SEASON, PHASE.REGULAR_SEASON),
				tradeEvent([late], [], SEASON, PHASE.AFTER_TRADE_DEADLINE),
			],
		);
		const handover = at(SEASON, PHASE.AFTER_TRADE_DEADLINE);
		const before = makeGm(1, [{ tid: TID, start: START, end: handover }]);
		const after = makeGm(2, [{ tid: TID, start: handover }]);

		const first = await loadEvidenceInput(before, TID);
		const second = await loadEvidenceInput(after, TID);
		assert.strictEqual(first.trades.length, 1);
		assert.deepStrictEqual(receivedAges(first), [24]);
		assert.strictEqual(second.trades.length, 1);
		assert.deepStrictEqual(receivedAges(second), [31]);
	});

	test("a team that never changes GM attributes every trade to that GM", async () => {
		const a = makePlayer({ pid: 10, age: 24 });
		const b = makePlayer({ pid: 11, age: 31 });
		await setup(
			[a, b],
			[
				tradeEvent([a], [], SEASON - 1, PHASE.DRAFT),
				tradeEvent([b], [], SEASON, PHASE.PLAYOFFS),
			],
		);
		const input = await loadEvidenceInput(gm, TID);
		assert.strictEqual(input.trades.length, 2);
	});

	test("events before the tenure and events with no phase are left out", async () => {
		const old = makePlayer({ pid: 10 });
		const legacy = makePlayer({ pid: 11 });
		await setup(
			[old, legacy],
			[
				tradeEvent([old], [], SEASON - 2, PHASE.REGULAR_SEASON),
				tradeEvent([legacy], [], SEASON, null),
			],
		);
		const input = await loadEvidenceInput(gm, TID);
		assert.strictEqual(input.trades.length, 0);
	});

	test("signings carry the player's age at the signing", async () => {
		const p = makePlayer({ pid: 10, age: 27 });
		await setup([p], [signingEvent(p, SEASON, PHASE.FREE_AGENCY)]);
		const input = await loadEvidenceInput(gm, TID);
		assert.deepStrictEqual(input.signings, [
			{ season: SEASON, age: 27, pos: "WR", amount: 5000, years: 2 },
		]);
	});

	test("an asset whose player is gone from the league is dropped", async () => {
		const ghost = makePlayer({ pid: 99 });
		const here = makePlayer({ pid: 10, age: 22 });
		await setup([here], [tradeEvent([ghost, here], [])]);
		const [trade] = (await loadEvidenceInput(gm, TID)).trades;
		assert.deepStrictEqual(
			trade!.received.map((asset) => asset.kind === "player" && asset.pid),
			[10],
		);
	});

	test("tenure seasons measure the time in charge, with the season in progress only partly counted", async () => {
		const spanning = makeGm(1, [
			{ tid: TID, start: at(SEASON - 2, PHASE.DRAFT) },
		]);
		await setup([], []);
		assert.approximately(
			(await loadEvidenceInput(spanning, TID)).tenureSeasons,
			1 + (1 - 5 / 9) + 1 / 9,
			1e-9,
		);

		const ended = makeGm(1, [
			{ tid: TID, start: START, end: at(SEASON - 1, PHASE.DRAFT) },
		]);
		assert.strictEqual((await loadEvidenceInput(ended, TID)).tenureSeasons, 1);
	});

	test("a season that has not been played is not a season of the tenure", async () => {
		g.setWithoutSavingToDB("phase", PHASE.PRESEASON);
		const fourSeasonsIn = makeGm(1, [
			{ tid: TID, start: at(SEASON - 4, PHASE.PRESEASON) },
		]);
		await setup([], []);
		assert.strictEqual(
			(await loadEvidenceInput(fourSeasonsIn, TID)).tenureSeasons,
			4,
		);
	});

	test("a GM hired this season is never given less than one season", async () => {
		const hired = makeGm(1, [
			{ tid: TID, start: at(SEASON, PHASE.REGULAR_SEASON) },
		]);
		await setup([], []);
		assert.strictEqual((await loadEvidenceInput(hired, TID)).tenureSeasons, 1);
	});

	test("trades per season divide by the seasons played, not by the season about to start", async () => {
		g.setWithoutSavingToDB("phase", PHASE.PRESEASON);
		const players = [10, 11, 12, 13].map((pid) => makePlayer({ pid }));
		await setup(
			players,
			players.map((p, i) =>
				tradeEvent([p], [], SEASON - 4 + i, PHASE.REGULAR_SEASON),
			),
		);
		const fourSeasonsIn = makeGm(1, [
			{ tid: TID, start: at(SEASON - 4, PHASE.PRESEASON) },
		]);
		const metric = computeEvidence(
			await loadEvidenceInput(fourSeasonsIn, TID),
		).find((m) => m.key === "tradesPerSeason");
		assert.strictEqual(metric!.value, 1);
	});

	test("carries the season and the salary cap", async () => {
		await setup([], []);
		const input = await loadEvidenceInput(gm, TID);
		assert.strictEqual(input.season, SEASON);
		assert.strictEqual(input.salaryCap, SALARY_CAP);
	});
});

describe("loadEvidenceInput roster", () => {
	test("arrival follows the transaction that put the player on the team", async () => {
		const inherited = makePlayer({ pid: 1, transactions: [] });
		const drafted = makePlayer({ pid: 2, transactions: [draftTx(SEASON - 1)] });
		const traded = makePlayer({
			pid: 3,
			transactions: [tradeTx(SEASON, PHASE.REGULAR_SEASON)],
		});
		const signed = makePlayer({
			pid: 4,
			transactions: [freeAgentTx(SEASON - 1, PHASE.FREE_AGENCY)],
		});
		const elsewhere = makePlayer({ pid: 5, tid: OTHER_TID });
		await setup([inherited, drafted, traded, signed, elsewhere], []);

		const { roster } = await loadEvidenceInput(gm, TID);
		const arrivals = Object.fromEntries(roster.map((r) => [r.pid, r.arrival]));
		assert.deepStrictEqual(arrivals, {
			1: "inherited",
			2: "draft",
			3: "trade",
			4: "freeAgent",
		});
	});

	test("a player who arrived before the GM did counts as inherited", async () => {
		const early = makePlayer({
			pid: 1,
			transactions: [tradeTx(SEASON - 3, PHASE.REGULAR_SEASON)],
		});
		await setup([early], []);
		const { roster } = await loadEvidenceInput(gm, TID);
		assert.strictEqual(roster[0]!.arrival, "inherited");
		assert.isFalse(roster[0]!.draftedByGm);
	});

	test("a player who joined the team again after an earlier stint uses the latest one", async () => {
		const returned = makePlayer({
			pid: 1,
			transactions: [
				draftTx(SEASON - 5),
				tradeTx(SEASON - 4, PHASE.REGULAR_SEASON, OTHER_TID),
				tradeTx(SEASON, PHASE.REGULAR_SEASON),
			],
		});
		await setup([returned], []);
		const { roster } = await loadEvidenceInput(gm, TID);
		assert.strictEqual(roster[0]!.arrival, "trade");
	});

	test("reads position, age and contract from the player", async () => {
		const qb = makePlayer({
			pid: 1,
			age: 30,
			pos: "QB",
			amount: 25_000,
			exp: SEASON + 2,
		});
		await setup([qb], []);
		const { roster } = await loadEvidenceInput(gm, TID);
		assert.deepStrictEqual(roster, [
			{
				pid: 1,
				pos: "QB",
				age: 30,
				contract: { amount: 25_000, exp: SEASON + 2 },
				arrival: "inherited",
				draftedByGm: false,
			},
		]);
	});

	test("a player with no contract is left off the roster", async () => {
		await setup([makePlayer({ pid: 1 })], []);
		const unsigned = (await idb.cache.players.get(1))!;
		unsigned.contracts = [];
		unsigned.contractDemand = { amount: 500, exp: SEASON };
		assert.deepStrictEqual((await loadEvidenceInput(gm, TID)).roster, []);
	});
});

describe("own draftees", () => {
	test("the kept count never exceeds the GM's own draftees", async () => {
		const keptWithEvent = makePlayer({
			pid: 1,
			transactions: [draftTx(SEASON - 1)],
		});
		const keptNoEvent = makePlayer({
			pid: 2,
			transactions: [draftTx(SEASON - 1)],
		});
		const lost = makePlayer({ pid: 3, tid: OTHER_TID });
		await setup(
			[keptWithEvent, keptNoEvent, lost],
			[draftEvent(1), draftEvent(3, TID), draftEvent(4, OTHER_TID)],
		);
		const input = await loadEvidenceInput(gm, TID);
		const kept = input.roster.filter((r) => r.draftedByGm).length;
		assert.strictEqual(kept, 2);
		assert.strictEqual(input.draftedCount, 3);
		assert.isAtMost(kept, input.draftedCount);

		const metric = computeEvidence(input).find(
			(m) => m.key === "ownDrafteesKept",
		);
		assert.approximately(metric!.value!, 2 / 3, 1e-9);
	});

	test("picks made by other teams or before the tenure are not the GM's draftees", async () => {
		await setup(
			[],
			[
				draftEvent(1, OTHER_TID),
				draftEvent(2, TID, SEASON - 2),
				draftEvent(3, TID),
			],
		);
		assert.strictEqual((await loadEvidenceInput(gm, TID)).draftedCount, 1);
	});

	test("a league with no draft events and no drafted players has a null share", async () => {
		await setup([makePlayer({ pid: 1 })], []);
		const input = await loadEvidenceInput(gm, TID);
		assert.strictEqual(input.draftedCount, 0);
		const metric = computeEvidence(input).find(
			(m) => m.key === "ownDrafteesKept",
		);
		assert.isNull(metric!.value);
	});
});

describe("event cursors", () => {
	const cursor = (
		eventEid: number,
		phase: Phase = PHASE.REGULAR_SEASON,
	): TenureMark => ({ season: SEASON, phase, eventEid });

	test("a takeover in the middle of a phase splits the trades by event", async () => {
		const early = makePlayer({ pid: 10, age: 22, tid: TID });
		const late = makePlayer({ pid: 11, age: 33, tid: TID });
		await setup(
			[early, late],
			[tradeEvent([early], []), tradeEvent([late], [])],
		);
		const [firstEid, secondEid] = [nextEid - 2, nextEid - 1];

		const handover = cursor(secondEid);
		const before = makeGm(2, [{ tid: TID, start: START, end: handover }]);
		const after = makeGm(3, [{ tid: TID, start: handover }]);

		assert.deepStrictEqual(
			receivedAges(await loadEvidenceInput(before, TID)),
			[22],
		);
		assert.deepStrictEqual(
			receivedAges(await loadEvidenceInput(after, TID)),
			[33],
		);
		assert.isBelow(firstEid, secondEid);
	});

	test("tenure marks without a cursor still split by phase", async () => {
		const early = makePlayer({ pid: 10, age: 22, tid: TID });
		const late = makePlayer({ pid: 11, age: 33, tid: TID });
		await setup(
			[early, late],
			[
				tradeEvent([early], [], SEASON, PHASE.PRESEASON),
				tradeEvent([late], [], SEASON, PHASE.REGULAR_SEASON),
			],
		);
		const handover = at(SEASON, PHASE.REGULAR_SEASON);
		const before = makeGm(2, [{ tid: TID, start: START, end: handover }]);
		const after = makeGm(3, [{ tid: TID, start: handover }]);
		assert.deepStrictEqual(
			receivedAges(await loadEvidenceInput(before, TID)),
			[22],
		);
		assert.deepStrictEqual(
			receivedAges(await loadEvidenceInput(after, TID)),
			[33],
		);
	});

	test("a signing arrival uses the transaction's event, so a mid-phase takeover decides it", async () => {
		const signed = makePlayer({
			pid: 10,
			transactions: [freeAgentTx(SEASON, PHASE.REGULAR_SEASON, nextEid)],
		});
		await setup([signed], [signingEvent(signed, SEASON, PHASE.REGULAR_SEASON)]);
		const eid = nextEid - 1;

		const early = makeGm(2, [{ tid: TID, start: START, end: cursor(eid) }]);
		const late = makeGm(3, [{ tid: TID, start: cursor(eid) }]);
		const arrival = async (executive: Executive) =>
			(await loadEvidenceInput(executive, TID)).roster[0]!.arrival;
		assert.strictEqual(await arrival(early), "inherited");
		assert.strictEqual(await arrival(late), "freeAgent");
	});

	test("a draft pick is dated by its draft event, so a draft day takeover splits it", async () => {
		const first = makePlayer({ pid: 10, transactions: [draftTx(SEASON)] });
		const second = makePlayer({ pid: 11, transactions: [draftTx(SEASON)] });
		await setup([first, second], [draftEvent(10), draftEvent(11)]);
		const secondEid = nextEid - 1;

		const handover = cursor(secondEid, PHASE.DRAFT);
		const before = makeGm(2, [{ tid: TID, start: START, end: handover }]);
		const after = makeGm(3, [{ tid: TID, start: handover }]);
		const drafted = async (executive: Executive) => {
			const roster = (await loadEvidenceInput(executive, TID)).roster;
			return roster.filter((p) => p.draftedByGm).map((p) => p.pid);
		};
		assert.deepStrictEqual(await drafted(before), [10]);
		assert.deepStrictEqual(await drafted(after), [11]);
	});

	test("a draft pick with no draft event keeps the transaction's phase", async () => {
		const p = makePlayer({ pid: 10, transactions: [draftTx(SEASON)] });
		await setup([p], []);
		const owner = makeGm(2, [
			{ tid: TID, start: cursor(5, PHASE.AFTER_DRAFT) },
		]);
		const roster = (await loadEvidenceInput(owner, TID)).roster;
		assert.strictEqual(roster[0]!.arrival, "inherited");
		const earlier = makeGm(3, [{ tid: TID, start: cursor(5, PHASE.PLAYOFFS) }]);
		assert.strictEqual(
			(await loadEvidenceInput(earlier, TID)).roster[0]!.arrival,
			"draft",
		);
	});

	test("an expansion draft pick belongs to the GM in charge when it happened", async () => {
		const p = makePlayer({
			pid: 10,
			transactions: [{ ...draftTx(SEASON), phase: PHASE.EXPANSION_DRAFT }],
		});
		await setup([p], [draftEvent(10)]);
		const eid = nextEid - 1;
		const hiredBefore = makeGm(2, [
			{ tid: TID, start: cursor(eid - 20, PHASE.PRESEASON) },
		]);
		const hiredAfter = makeGm(3, [
			{ tid: TID, start: cursor(eid + 1, PHASE.PRESEASON) },
		]);
		const arrival = async (executive: Executive) =>
			(await loadEvidenceInput(executive, TID)).roster[0]!.arrival;
		assert.strictEqual(await arrival(hiredBefore), "draft");
		assert.strictEqual(await arrival(hiredAfter), "inherited");
	});
});
