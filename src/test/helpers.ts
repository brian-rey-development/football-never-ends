import { makeSeededRandom } from "@fne/kernel";
import { vi } from "vitest";
import Cache from "../worker/db/Cache.ts";
import { idb } from "../worker/db/idb.ts";
import { STORES, type Store } from "../worker/db/cacheStores.ts";
import g from "../worker/util/g.ts";
import helpers from "../worker/util/helpers.ts";
import local from "../worker/util/local.ts";
import type { AiScoutingReport } from "@fne/football/scouting";
import type { ScoutingReport } from "../common/types/player.ts";
import { getCurrentContract } from "../common/contracts.ts";
import { addContract, createContract } from "../worker/core/contract/index.ts";
import {
	defaultGameAttributes,
	footballOverrides,
} from "../common/defaultGameAttributes.ts";

export const mockIDBLeague = (): any => {
	const queries = {
		get() {
			return undefined;
		},
		getAll() {
			return [];
		},
		async *iterate() {},
		async *[Symbol.asyncIterator]() {},
	};

	const store = {
		...queries,
		index() {
			return queries;
		},
	};

	const league = {
		get: queries.get,
		getAll: queries.getAll,
		// Test files share a worker, so the next file to create a real league closes whatever this mock left open
		close() {},
		transaction() {
			return {
				store,
				objectStore() {
					return store;
				},
			};
		},
	};

	return league;
};

/**
 * Finds the number of times an element appears in an array.
 *
 * @memberOf test.core
 * @param {Array} array The array to search over.
 * @param {*} x Element to search for
 * @return {number} The number of times x was found in array.
 */
export function numInArrayEqualTo<T>(array: T[], x: T): number {
	let n = 0;
	let idx = array.indexOf(x);

	while (idx !== -1) {
		n += 1;
		idx = array.indexOf(x, idx + 1);
	}

	return n;
}

export const resetCache = async (
	data: Partial<Record<Store, Readonly<any[]>>>,
	{ stubFlush = true }: { stubFlush?: boolean } = {},
) => {
	idb.cache = new Cache(); // We want these to do nothing while testing, usually
	local.scoutingNorms = { key: "", byPos: {} };

	idb.cache.fill = async () => {};

	if (stubFlush) {
		idb.cache.flush = async () => {};
	}

	for (const store of STORES) {
		// This stuff is all needed because a real Cache.fill is not called.
		idb.cache._data[store] = {};
		idb.cache._deletes[store] = new Set();
		idb.cache._dirtyRecords[store] = new Set();
		idb.cache._maxIds[store] = -1;

		idb.cache._markDirtyIndexes(store);
	}

	idb.cache._status = "full";

	if (!data) {
		return;
	}

	if (data.executives) {
		await idb.cache.executives.addAll(data.executives);
	}

	if (data.players) {
		// Like at league creation, players on a team sign their contract demands
		for (const p of data.players) {
			if (p.tid >= 0 && p.contractDemand && !getCurrentContract(p)) {
				addContract(
					p,
					createContract({
						contract: p.contractDemand,
						type: "unknown",
					}),
				);
			}
		}

		await idb.cache.players.addAll(data.players);
	}

	if (data.schedule) {
		await idb.cache.schedule.addAll(data.schedule);
	}

	if (data.teams) {
		await idb.cache.teams.addAll(data.teams);
	}

	if (data.teamSeasons) {
		await idb.cache.teamSeasons.addAll(data.teamSeasons);
	}

	if (data.teamStats) {
		await idb.cache.teamStats.addAll(data.teamStats);
	}

	if (data.trade) {
		await idb.cache.trade.addAll(data.trade);
	}
};

export const resetG = () => {
	const season = 2016;
	const teams = helpers.getTeamsDefault();
	Object.assign(g, defaultGameAttributes);

	Object.assign(g, footballOverrides);

	Object.assign(g, {
		userTid: 0,
		userTids: [0],
		season,
		startingSeason: season,
		teamInfoCache: teams.map((t) => ({
			abbrev: t.abbrev,
			disabled: false,
			imgURL: t.imgURL,
			imgURLSmall: t.imgURLSmall,
			name: t.name,
			region: t.region,
		})),
		gracePeriodEnd: season + 2,
		numTeams: teams.length,
		numActiveTeams: teams.length,
		// A unit test is about one piece of the pro league, and the ones about college turn it on themselves
		collegeLeague: false,
	});
};

export const makeScoutingReport = (
	tid: number,
	precision: number,
): ScoutingReport => {
	const snapshot = { ovr: 50, ovrRange: [40, 60] as [number, number] };
	return {
		tid,
		season: 2016,
		phase: 0,
		deliveredSeason: 2016,
		deliveredPhase: 0,
		precision,
		text: "",
		before: snapshot,
		after: snapshot,
	};
};

// What an AI team's scouts have on a player as the player stores it: reports of one season, each worth the same
export const makeAiReports = (
	tid: number,
	precision: number,
	{
		season = 2016,
		count = 1,
		first = 0,
	}: { season?: number; count?: number; first?: number } = {},
): Record<number, AiScoutingReport[]> => ({
	[tid]: [{ season, precision, count, first }],
});

// For test files that replace globals. Test files of a project share a worker, and fake-indexeddb/auto sets its globals only the first time a file of the worker imports it, so a file that deleted them would leave the files after it without a database. Returns the function that puts the globals back as they were.
export const saveGlobals = (names: readonly string[]) => {
	const saved = names.map(
		(name) => [name, Reflect.get(globalThis, name)] as const,
	);
	return () => {
		for (const [name, value] of saved) {
			if (value === undefined) {
				Reflect.deleteProperty(globalThis, name);
			} else {
				Reflect.set(globalThis, name, value);
			}
		}
	};
};

// For test files that change g and local and have to leave them as they found them, because test files share one worker. Returns the function that puts everything back.
export const saveWorkerState = () => {
	const savedG = { ...g };
	const savedLocal = {
		playerOvrMean: local.playerOvrMean,
		playerOvrStd: local.playerOvrStd,
		playerOvrMeanStdStale: local.playerOvrMeanStdStale,
		autoPlayUntil: local.autoPlayUntil,
		scoutingNorms: local.scoutingNorms,
		scoutingLevels: new Map(local.scoutingLevels),
	};
	return () => {
		for (const key of Object.keys(g)) {
			if (!(key in savedG)) {
				Reflect.deleteProperty(g, key);
			}
		}
		Object.assign(g, savedG);
		Object.assign(local, savedLocal);
	};
};

export const startAutoPlay = (season: number, phase: number) => {
	local.autoPlayUntil = {
		season,
		phase,
		start: Date.now(),
		resolve: () => {},
		reject: () => {},
	};
};

// Runs the function with Math.random reproducible, and restores it even if the function throws
export const withSeededRandom = async <T>(
	seed: number,
	run: () => Promise<T> | T,
): Promise<T> => {
	const restore = seedMathRandom(seed);
	try {
		return await run();
	} finally {
		restore();
	}
};

// Makes everything that calls Math.random reproducible, until the returned function is called
export const seedMathRandom = (seed: number) => {
	const spy = vi
		.spyOn(Math, "random")
		.mockImplementation(makeSeededRandom(seed));
	return () => spy.mockRestore();
};

const asObject = (value: unknown) =>
	typeof value === "object" && value !== null ? value : undefined;

const getProcess = () => asObject(Reflect.get(globalThis, "process"));

// An environment variable, for tests that print or measure when asked to. The worker's type environment has no process, so it is looked for and checked at run time.
export const getEnv = (name: string): string | undefined => {
	const proc = getProcess();
	const env = proc && asObject(Reflect.get(proc, "env"));
	const value: unknown = env && Reflect.get(env, name);
	return typeof value === "string" ? value : undefined;
};

const MICROSECONDS_PER_MS = 1000;

// CPU time of this process in milliseconds, user and system together, which does not move with what else the machine is doing the way the wall clock does
export const getCpuMs = (): number => {
	const proc = getProcess();
	const read: unknown = proc && Reflect.get(proc, "cpuUsage");
	if (typeof read !== "function") {
		throw new TypeError("CPU time needs process.cpuUsage");
	}
	const usage = asObject(read.call(proc));
	const user: unknown = usage && Reflect.get(usage, "user");
	const system: unknown = usage && Reflect.get(usage, "system");
	if (typeof user !== "number" || typeof system !== "number") {
		throw new TypeError("process.cpuUsage did not return numbers");
	}
	return (user + system) / MICROSECONDS_PER_MS;
};

// Adds a line to a file, for measurements that console output would lose when a runner swallows it
export const appendToFile = (path: string, text: string) => {
	const proc = getProcess();
	const load: unknown = proc && Reflect.get(proc, "getBuiltinModule");
	if (typeof load !== "function") {
		throw new TypeError(
			"Files can only be written where process has getBuiltinModule",
		);
	}
	const fs = asObject(load.call(proc, "node:fs"));
	const append: unknown = fs && Reflect.get(fs, "appendFileSync");
	if (typeof append !== "function") {
		throw new TypeError("node:fs has no appendFileSync");
	}
	append.call(fs, path, text);
};

// The memory in use after a full collection, for measuring what a structure costs, which is the heap and the backing stores of typed arrays, because the heap alone does not count the numbers of a Float32Array or a Float64Array of more than a few elements. Needs NODE_OPTIONS=--expose-gc.
export const getHeapAfterGc = (): number => {
	const collect: unknown = Reflect.get(globalThis, "gc");
	if (typeof collect !== "function") {
		throw new TypeError("Run with NODE_OPTIONS=--expose-gc");
	}
	collect();
	const proc = getProcess();
	const memoryUsage: unknown = proc && Reflect.get(proc, "memoryUsage");
	const usage: unknown =
		typeof memoryUsage === "function" ? memoryUsage.call(proc) : undefined;
	const heapUsed: unknown = usage && Reflect.get(Object(usage), "heapUsed");
	const arrayBuffers: unknown =
		usage && Reflect.get(Object(usage), "arrayBuffers");
	if (typeof heapUsed !== "number" || typeof arrayBuffers !== "number") {
		throw new TypeError("process has no memoryUsage");
	}
	return heapUsed + arrayBuffers;
};
