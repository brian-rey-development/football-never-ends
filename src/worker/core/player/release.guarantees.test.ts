import "fake-indexeddb/auto";
import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import { PHASE } from "../../../common/constants.ts";
import type { Contract } from "../../../common/types/contract.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import { resetCache, resetG, saveWorkerState } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { getOwedContracts } from "../contract/index.ts";
import playerGenerate from "./generate.ts";
import release from "./release.ts";
import teamGenerate from "../team/generate.ts";
import getPayroll from "../team/getPayroll.ts";

const SEASON = 2016;
const TID = 0;
const NUM_TEAMS = 2;
const PID = 1;
const AMOUNTS = [1000, 2000, 3000];
const PRIOR_SEASON = SEASON - 1;

let restoreWorkerState = () => {};

beforeAll(() => {
	restoreWorkerState = saveWorkerState();
});

afterAll(() => restoreWorkerState());

const makePlayer = (contract: Partial<Contract>): Player => {
	const p = playerGenerate(TID, 25, PRIOR_SEASON, true);
	delete p.contractDemand;
	p.contracts = [
		{
			type: "freeAgent",
			start: SEASON,
			amounts: AMOUNTS,
			payments: [],
			...contract,
		},
	];
	return { ...p, pid: PID };
};

const setup = async (phase: Phase, contract: Partial<Contract>) => {
	resetG();
	g.setWithoutSavingToDB("numTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("numActiveTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("phase", phase);
	await resetCache({
		players: [makePlayer(contract)],
		teams: helpers.getTeamsDefault().slice(0, NUM_TEAMS).map(teamGenerate),
	});
};

const releaseIt = async (justDrafted = false) => {
	const p = await idb.cache.players.get(PID);
	assert(p);
	const undo = await release(p, justDrafted);
	const released = await idb.cache.players.get(PID);
	assert(released);
	return { released, undo };
};

const owedIn = (season: number) => getPayroll(TID, season);

describe("release with guarantees", () => {
	beforeEach(() => {
		resetG();
	});

	test("an offseason release owes nothing once the guarantee has run out", async () => {
		const payments = [{ season: PRIOR_SEASON, tid: TID, amount: 500 }];
		await setup(PHASE.PRESEASON, {
			start: PRIOR_SEASON,
			guaranteedThrough: PRIOR_SEASON,
			payments,
		});
		assert.strictEqual(await owedIn(SEASON), AMOUNTS[1]);

		const { released } = await releaseIt();

		assert.strictEqual(await owedIn(SEASON), 0);
		assert.strictEqual(await owedIn(SEASON + 1), 0);
		assert.strictEqual(released.owedByTids, undefined);
		assert.deepStrictEqual(await getOwedContracts(TID), []);
		const contract = released.contracts[0]!;
		assert.deepStrictEqual(contract.amounts, [AMOUNTS[0]]);
		assert.deepStrictEqual(contract.payments, payments);
	});

	test("a contract that has not started and has no guarantee ends with nobody owing it", async () => {
		await setup(PHASE.RESIGN_PLAYERS, {
			start: SEASON + 1,
			guaranteedThrough: SEASON,
		});
		assert.strictEqual(await owedIn(SEASON + 1), AMOUNTS[0]);

		const { released } = await releaseIt();

		assert.strictEqual(await owedIn(SEASON + 1), 0);
		assert.strictEqual(released.owedByTids, undefined);
		assert.deepStrictEqual(released.contracts, []);
		assert.deepStrictEqual(await getOwedContracts(TID), []);
	});

	test("a never-paid contract that is cut leaves no salary history and a demand to start from", async () => {
		await setup(PHASE.PRESEASON, { guaranteedThrough: PRIOR_SEASON });

		const { released } = await releaseIt();

		assert.deepStrictEqual(released.contracts, []);
		assert.strictEqual(released.owedByTids, undefined);
		assert.strictEqual(released.contractDemand?.amount, AMOUNTS[0]);
		assert.strictEqual(await owedIn(SEASON), 0);
	});

	test("one guaranteed season left is owed and nothing after it", async () => {
		await setup(PHASE.PRESEASON, { guaranteedThrough: SEASON });

		const { released } = await releaseIt();

		assert.strictEqual(await owedIn(SEASON), AMOUNTS[0]);
		assert.strictEqual(await owedIn(SEASON + 1), 0);
		assert.deepStrictEqual(released.owedByTids, [TID]);
		assert.deepStrictEqual(released.contracts[0]!.amounts, [AMOUNTS[0]]);
	});

	test("a cut on day one of the regular season, before any game, still owes nothing", async () => {
		await setup(PHASE.REGULAR_SEASON, { guaranteedThrough: PRIOR_SEASON });

		const { released } = await releaseIt();

		assert.strictEqual(await owedIn(SEASON), 0);
		assert.strictEqual(released.owedByTids, undefined);
		assert.deepStrictEqual(released.contracts, []);
	});

	test("once a game has been paid the current season is owed even if it was not guaranteed", async () => {
		await setup(PHASE.REGULAR_SEASON, {
			guaranteedThrough: PRIOR_SEASON,
			payments: [{ season: SEASON, tid: TID, amount: AMOUNTS[0]! / 17 }],
		});

		const { released } = await releaseIt();

		assert.strictEqual(await owedIn(SEASON), AMOUNTS[0]);
		assert.strictEqual(await owedIn(SEASON + 1), 0);
		assert.deepStrictEqual(released.owedByTids, [TID]);
	});

	test("a contract without guaranteedThrough is owed in full", async () => {
		await setup(PHASE.PRESEASON, {});

		const { released } = await releaseIt();

		for (const [i, amount] of AMOUNTS.entries()) {
			assert.strictEqual(await owedIn(SEASON + i), amount);
		}
		assert.deepStrictEqual(released.owedByTids, [TID]);
		assert.deepStrictEqual(released.contracts[0]!.amounts, AMOUNTS);
		assert.strictEqual(released.contracts[0]!.guaranteedThrough, undefined);
	});

	// Drafted after the playoffs, so the contract starts next season
	const NEXT = SEASON + 1;

	test("a just drafted player with nothing guaranteed is cut for free", async () => {
		await setup(PHASE.DRAFT, {
			type: "rookie",
			start: NEXT,
			guaranteedThrough: NEXT - 1,
		});

		const { released } = await releaseIt(true);

		assert.strictEqual(await owedIn(NEXT), 0);
		assert.strictEqual(released.owedByTids, undefined);
		assert.deepStrictEqual(released.contracts, []);
	});

	test("a just drafted player with a guaranteed season owes it", async () => {
		await setup(PHASE.DRAFT, {
			type: "rookie",
			start: NEXT,
			guaranteedThrough: NEXT,
		});

		const { released } = await releaseIt(true);

		assert.strictEqual(await owedIn(NEXT), AMOUNTS[0]);
		assert.strictEqual(await owedIn(NEXT + 1), 0);
		assert.deepStrictEqual(released.owedByTids, [TID]);
		assert.deepStrictEqual(released.contracts[0]!.amounts, [AMOUNTS[0]]);
	});

	test("a just drafted first-round pick is owed in full", async () => {
		await setup(PHASE.DRAFT, {
			type: "rookie",
			start: NEXT,
			guaranteedThrough: NEXT + AMOUNTS.length - 1,
		});

		await releaseIt(true);

		for (const [i, amount] of AMOUNTS.entries()) {
			assert.strictEqual(await owedIn(NEXT + i), amount);
		}
	});

	test("undoing a release restores the amounts and the guarantee", async () => {
		await setup(PHASE.PRESEASON, { guaranteedThrough: SEASON });
		const { undo } = await releaseIt();

		assert(await undo());

		const p = await idb.cache.players.get(PID);
		assert(p);
		assert.strictEqual(p.tid, TID);
		assert.strictEqual(p.owedByTids, undefined);
		assert.deepStrictEqual(p.contracts[0]!.amounts, AMOUNTS);
		assert.strictEqual(p.contracts[0]!.guaranteedThrough, SEASON);
	});
});
