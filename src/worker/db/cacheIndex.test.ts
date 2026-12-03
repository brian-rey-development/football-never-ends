import { makeSeededRandom } from "@fne/kernel";
import { assert, beforeEach, describe, test } from "vitest";
import type { DraftPickWithoutKey } from "../../common/types/draft.ts";
import { resetCache, resetG } from "../../test/helpers.ts";
import type { Store } from "./cacheStores.ts";
import type { IndexedRow } from "./cacheIndex.ts";
import { idb } from "./idb.ts";
import generate from "../core/player/generate.ts";

const TID = 3;
const PLAYERS_ON_TEAM = 5;
const NUM_TEAMS = 6;
const NUM_PLAYERS = 40;
const NUM_DRAFT_PICKS = 30;
const NUM_BATCHES = 150;
const MAX_OPERATIONS_PER_BATCH = 4;
const SEED = 11;
const SEASON = 2016;

// Retired, undrafted and free agent, which are keys that JavaScript does not order numerically
const TIDS = [-3, -2, -1, ...Array.from({ length: NUM_TEAMS }, (_, i) => i)];
const DRAFT_PICK_SEASONS = [
	SEASON,
	SEASON + 1,
	"fantasy",
	"expansion",
] as const;

const getPids = async (tid: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", tid)).map((p) => p.pid);

const resetPlayers = async (count: number, getTid: (i: number) => number) => {
	resetG();
	const players = Array.from({ length: count }, (_, i) =>
		generate(getTid(i), 25, SEASON - 1, true),
	);
	await resetCache({ players });
};

describe("index queries", () => {
	beforeEach(async () => {
		await resetPlayers(PLAYERS_ON_TEAM, () => TID);
	});

	test("changing a returned array does not change later results", async () => {
		const before = await getPids(TID);
		const returned = await idb.cache.players.indexGetAll("playersByTid", TID);
		returned.reverse();
		returned.pop();
		assert.deepEqual(await getPids(TID), before);
	});

	test("querying while a row's key was changed but not put back throws", async () => {
		const [p] = await idb.cache.players.indexGetAll("playersByTid", TID);
		p!.tid = TID + 1;
		let caught: unknown;
		try {
			await getPids(TID);
		} catch (error_) {
			caught = error_;
		}
		assert.instanceOf(caught, Error);
		assert.include(caught.message, "Put the row back in the cache");
	});

	test("a rebuild does not hide a row changed in place but not put back", async () => {
		const [p, p2] = await idb.cache.players.indexGetAll("playersByTid", TID);
		p!.tid = TID + 1;
		let caught: unknown;
		try {
			// A different object with the same primary key forces a rebuild
			await idb.cache.players.put({ ...p2! });
		} catch (error_) {
			caught = error_;
		}
		assert.instanceOf(caught, Error);
		assert.include(caught.message, "Put the row back in the cache");
	});
});

type Index = keyof typeof idb.cache._indexes & string;
type Operation = () => Promise<void>;

// Every index as [key, ids] pairs in the order a range query would return them, plus the key each row is recorded under
const snapshot = (indexes: readonly Index[], pk: string) => {
	const getId = (row: IndexedRow) => Number(row[pk]);
	return indexes.map((name) => ({
		buckets: Object.entries(
			idb.cache._indexes[name] as Record<string, IndexedRow[]>,
		).map(([key, rows]) => [key, rows.map(getId)]),
		keys: [...(idb.cache._indexKeys[name] ?? new Map())]
			.map(([row, key]) => [getId(row), key] as const)
			.sort((a, b) => a[0] - b[0]),
	}));
};

// Rebuilds into the cache, snapshots, then puts back the incremental state, so later steps keep building on it
const snapshotOfRebuild = (
	store: Store,
	indexes: readonly Index[],
	pk: string,
) => {
	const cache = idb.cache;
	const saved = {
		_indexes: { ...cache._indexes },
		_indexKeys: { ...cache._indexKeys },
		_multiEntryKeys: { ...cache._multiEntryKeys },
		_dirtyIndexes: new Set(cache._dirtyIndexes),
	};
	cache._refreshIndexes(store);
	const rebuilt = snapshot(indexes, pk);
	Object.assign(cache, saved);
	return rebuilt;
};

const runBatches = async ({
	store,
	indexes,
	pk,
	operations,
	query,
}: {
	store: Store;
	indexes: readonly Index[];
	pk: string;
	operations: Operation[];
	query: Operation;
}) => {
	const random = makeSeededRandom(SEED);
	for (let batch = 0; batch < NUM_BATCHES; batch++) {
		const size = 1 + Math.floor(random() * MAX_OPERATIONS_PER_BATCH);
		for (let i = 0; i < size; i++) {
			await operations[Math.floor(random() * operations.length)]!();
		}

		// Any query brings the indexes up to date
		await query();
		const incremental = snapshot(indexes, pk);
		assert.deepEqual(
			incremental,
			snapshotOfRebuild(store, indexes, pk),
			`after batch ${batch}`,
		);
	}
};

const makePick =
	<T>(random: () => number) =>
	(items: readonly T[]) =>
		items[Math.floor(random() * items.length)]!;

const makePlayerOperations = (random: () => number): Operation[] => {
	const pickTid = makePick<number>(random);
	const randomPlayer = async () =>
		makePick<Awaited<ReturnType<typeof idb.cache.players.getAll>>[number]>(
			random,
		)(await idb.cache.players.getAll());
	const deleted: Awaited<ReturnType<typeof randomPlayer>>[] = [];

	const changeTid = async () => {
		const p = await randomPlayer();
		p.tid = pickTid(TIDS);
		await idb.cache.players.put(p);
	};
	const changeRetiredYear = async () => {
		const p = await randomPlayer();
		p.retiredYear = random() < 0.5 ? Infinity : SEASON;
		await idb.cache.players.put(p);
	};
	const changeDraftYear = async () => {
		const p = await randomPlayer();
		p.draft.year = SEASON - Math.floor(random() * 3);
		await idb.cache.players.put(p);
	};
	const changeOwedByTids = async () => {
		const p = await randomPlayer();
		p.owedByTids =
			random() < 0.5 ? [] : [pickTid(TIDS.filter((tid) => tid >= 0))];
		await idb.cache.players.put(p);
	};
	const add = async () => {
		await idb.cache.players.add(generate(pickTid(TIDS), 22, SEASON, true));
	};
	const replace = async () => {
		const p = await randomPlayer();
		await idb.cache.players.put({ ...p, tid: pickTid(TIDS) });
	};
	const remove = async () => {
		const p = await randomPlayer();
		deleted.push(p);
		await idb.cache.players.delete(p.pid);
	};
	const restore = async () => {
		const p = deleted.pop();
		if (p) {
			await idb.cache.players.put(p);
		}
	};

	return [
		changeTid,
		changeTid,
		changeRetiredYear,
		changeDraftYear,
		changeOwedByTids,
		add,
		replace,
		remove,
		restore,
	];
};

const makeDraftPickOperations = (random: () => number): Operation[] => {
	const pickTid = makePick<number>(random);
	const pickSeason = makePick<(typeof DRAFT_PICK_SEASONS)[number]>(random);
	const randomDraftPick = async () =>
		makePick<Awaited<ReturnType<typeof idb.cache.draftPicks.getAll>>[number]>(
			random,
		)(await idb.cache.draftPicks.getAll());

	const changeTid = async () => {
		const dp = await randomDraftPick();
		dp.tid = pickTid(TIDS.filter((tid) => tid >= 0));
		await idb.cache.draftPicks.put(dp);
	};
	const changeSeason = async () => {
		const dp = await randomDraftPick();
		dp.season = pickSeason(DRAFT_PICK_SEASONS);
		await idb.cache.draftPicks.put(dp);
	};

	return [changeTid, changeTid, changeSeason];
};

describe("incremental index updates", () => {
	test("match a full rebuild for players", async () => {
		await resetPlayers(NUM_PLAYERS, (i) => i % NUM_TEAMS);
		await runBatches({
			store: "players",
			indexes: ["playersByTid", "playersByDraftYearRetiredYear"],
			pk: "pid",
			operations: makePlayerOperations(makeSeededRandom(SEED)),
			query: async () => {
				await getPids(0);
			},
		});
	});

	test("match a full rebuild for draft picks, including string seasons", async () => {
		resetG();
		const draftPicks: DraftPickWithoutKey[] = Array.from(
			{ length: NUM_DRAFT_PICKS },
			(_, i) => ({
				tid: i % NUM_TEAMS,
				originalTid: i % NUM_TEAMS,
				round: 1,
				pick: 0,
				season: DRAFT_PICK_SEASONS[i % DRAFT_PICK_SEASONS.length]!,
			}),
		);
		await resetCache({});
		for (const dp of draftPicks) {
			await idb.cache.draftPicks.add(dp);
		}
		await runBatches({
			store: "draftPicks",
			indexes: ["draftPicksBySeason", "draftPicksByTid"],
			pk: "dpid",
			operations: makeDraftPickOperations(makeSeededRandom(SEED)),
			query: async () => {
				await idb.cache.draftPicks.indexGetAll("draftPicksByTid", 0);
			},
		});
	});
});
