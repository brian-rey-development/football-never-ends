import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import {
	cleanup,
	createSimLeague,
	PRO_ONLY,
} from "../../../test/smoke-helpers.ts";
import { SIMULATION_TIMEOUT_MS } from "../../../test/timeouts.ts";
import connectMeta from "../../db/connectMeta.ts";
import { idb } from "../../db/idb.ts";
import { SafeIdb } from "../../db/SafeIdb.ts";
import g from "../../util/g.ts";
import { boardDraftYear, loadBoardClass } from "./boardClass.ts";
import { projectOrder, runMockDraft } from "./mockDraft.ts";
import { saveDraftBoard } from "../../api/draftBoard.ts";
import { loadDraftBoard } from "../../views/draftBoard.ts";

const BOARD_DEPTH_FROM_BOTTOM = 3;

describe("mock draft", () => {
	beforeAll(async () => {
		idb.league = undefined as never;
		idb.meta = new SafeIdb(connectMeta);
		// The board lists the class the pros generate, which a college league keeps in college until its season ends
		await createSimLeague("Test", PRO_ONLY);
	}, SIMULATION_TIMEOUT_MS);
	afterAll(cleanup);

	test("before pick numbers exist, the order is projected and numbered within each round", async () => {
		const { slots, projected } = await projectOrder(boardDraftYear());
		assert.isTrue(projected);
		const teams = g.get("numActiveTeams");
		assert.lengthOf(slots, teams * g.get("numDraftRounds"));
		for (const [i, slot] of slots.entries()) {
			assert.strictEqual(slot.round, Math.floor(i / teams) + 1);
			assert.strictEqual(slot.pick, (i % teams) + 1);
		}
	});

	test("every slot gets a different player of the class, and nobody is drafted for real", async () => {
		const draftYear = boardDraftYear();
		const { available } = await loadBoardClass(draftYear);
		const mock = await runMockDraft(draftYear, []);
		const pids = mock.picks.map((pick) => pick.pid);
		assert.strictEqual(new Set(pids).size, pids.length);
		const inClass = new Set(available.map((p) => p.pid));
		assert.isTrue(pids.every((pid) => inClass.has(pid)));
		const still = await idb.cache.players.indexGetAll(
			"playersByTid",
			PLAYER.UNDRAFTED,
		);
		assert.isTrue(pids.every((pid) => still.some((p) => p.pid === pid)));
	});

	test("the user's picks come from his board in its order", async () => {
		const draftYear = boardDraftYear();
		const { available } = await loadBoardClass(draftYear);
		const deep = available.slice(-BOARD_DEPTH_FROM_BOTTOM);
		const entries = deep.map((p) => ({ pid: p.pid, tier: 0 }));
		const mock = await runMockDraft(draftYear, entries);
		const mine = mock.picks.filter((pick) =>
			g.get("userTids").includes(pick.tid),
		);
		assert.deepStrictEqual(
			mine.slice(0, deep.length).map((pick) => pick.pid),
			deep.map((p) => p.pid),
		);
		assert.isTrue(mine.slice(0, deep.length).every((pick) => pick.fromBoard));
	});

	test("the board view lists ranked players first and the rest of the class after", async () => {
		const draftYear = boardDraftYear();
		const { available } = await loadBoardClass(draftYear);
		const [first, second] = [available[5]!, available[0]!];
		await saveDraftBoard({
			draftYear,
			tiers: [{ id: 0, name: "Top" }],
			entries: [
				{ pid: first.pid, tier: 0, tag: "must" },
				{ pid: second.pid, tier: 0 },
			],
		});
		const view = await loadDraftBoard();
		assert.deepStrictEqual(
			view.ranked.map((row) => [row.rank, row.pid, row.tag]),
			[
				[1, first.pid, "must"],
				[2, second.pid, undefined],
			],
		);
		assert.notInclude(
			view.unranked.map((p) => p.pid),
			first.pid,
		);
		assert.strictEqual(view.unranked.length, available.length - 2);
	});

	test("a board with a player twice, an unknown tier or a made-up tag is refused", async () => {
		const draftYear = boardDraftYear();
		const tiers = [{ id: 0, name: "" }];
		const bad = [
			[
				{ pid: 1, tier: 0 },
				{ pid: 1, tier: 0 },
			],
			[{ pid: 1, tier: 9 }],
			[{ pid: 1, tier: 0, tag: "lock" as never }],
		];
		for (const entries of bad) {
			let threw = false;
			try {
				await saveDraftBoard({ draftYear, tiers, entries });
			} catch {
				threw = true;
			}
			assert.isTrue(threw);
		}
	});
});
