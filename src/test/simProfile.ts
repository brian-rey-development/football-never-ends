import { hashString31, makeSeededRandom, last } from "@fne/kernel";
import "fake-indexeddb/auto";
import { createAndSim } from "./smoke-helpers.ts";
import { vi } from "vitest";
import * as runPicks from "../worker/core/draft/runPicks.ts";
import * as autoSign from "../worker/core/freeAgents/autoSign.ts";
import * as decreaseDemands from "../worker/core/freeAgents/decreaseDemands.ts";
import * as develop from "../worker/core/player/develop.ts";
import * as playerFormat from "../worker/core/player/format/index.ts";
import * as updateClinchedPlayoffs from "../worker/core/team/updateClinchedPlayoffs.ts";
import * as betweenAiTeams from "../worker/core/trade/betweenAiTeams.ts";
import { idb } from "../worker/db/idb.ts";
import { setStaleRowChecks } from "../worker/db/CacheIndexes.ts";
import g from "../worker/util/g.ts";
import { memoizedEstimate } from "../worker/core/scouting/estimate/liveEstimator.ts";
import { setTraitMode } from "../worker/core/executive/testing/switches.ts";
import { type TraitMode } from "../worker/core/executive/testing/internals.ts";

type Timing = { calls: number; ms: number };
type Undo = () => void;

type CpuProfileModule = {
	startCpuProfile: (outputPath: string) => Promise<() => Promise<void>>;
};

type CpuUsage = { user: number; system: number };
type NodeProcess = {
	env: Record<string, string | undefined>;
	cpuUsage: (since?: CpuUsage) => CpuUsage;
};

// src is type checked without Node types, so reach the process through globalThis
const nodeProcess = (globalThis as { process?: NodeProcess }).process;
const env = nodeProcess?.env ?? {};

export const isSimProfileEnabled = env.PROFILE_SIM !== undefined;

export const SIM_PROFILE_TIMEOUT_MS = 60 * 60 * 1000;

const DEFAULT_NUM_SEASONS = 3;
const DEFAULT_SEED = 1;

// Outside of src, so it can use Node types. The specifier is a variable so the web type check does not follow it.
const CPU_PROFILE_MODULE = "../../tools/profile/cpuProfile.ts";

const timings = new Map<string, Timing>();

const readIntEnv = (name: string, fallback: number) => {
	const raw = env[name];
	if (raw === undefined) {
		return fallback;
	}
	const value = Number(raw);
	if (!Number.isInteger(value)) {
		throw new Error(`${name} must be an integer, got "${raw}"`);
	}
	return value;
};

const TRAIT_MODES: readonly TraitMode[] = [
	"neutral",
	"drawn",
	"off",
	"extreme",
];

// Neutral by default, so a plain profile run keeps the fingerprints it had before GM traits existed
export const readTraitMode = (): TraitMode => {
	const raw = env.PROFILE_TRAITS;
	if (raw === undefined) {
		return "neutral";
	}
	const mode = TRAIT_MODES.find((candidate) => candidate === raw);
	if (!mode) {
		throw new Error(
			`PROFILE_TRAITS must be one of ${TRAIT_MODES.join(", ")}, got "${raw}"`,
		);
	}
	return mode;
};

const record = (label: string, ms: number) => {
	const timing = timings.get(label) ?? { calls: 0, ms: 0 };
	timing.calls += 1;
	timing.ms += ms;
	timings.set(label, timing);
};

const timeAsync = async <T>(label: string, run: () => Promise<T>) => {
	const start = performance.now();
	try {
		return await run();
	} finally {
		record(label, performance.now() - start);
	}
};

type AsyncModule = { default: (...args: never[]) => unknown };

// Spies on the owning module's default export, which every importer reads through the module namespace under vitest
const wrapAsync = (label: string, module: AsyncModule): Undo => {
	const original = module.default;
	const spy = vi
		.spyOn(module, "default")
		.mockImplementation((...args) =>
			timeAsync(label, () =>
				Promise.resolve(Reflect.apply(original, undefined, args)),
			),
		);
	return () => {
		spy.mockRestore();
	};
};

const wrapFlush = (): Undo => {
	const original = idb.cache.flush.bind(idb.cache);
	const spy = vi
		.spyOn(idb.cache, "flush")
		.mockImplementation((...args) =>
			timeAsync("idb.cache.flush", () => original(...args)),
		);
	return () => {
		spy.mockRestore();
	};
};

const callerSite = () => {
	const caller =
		new Error().stack
			?.split("\n")
			.slice(1)
			.find(
				(line) =>
					!line.includes("simProfile.ts") && !line.includes("node_modules"),
			)
			?.trim() ?? "?";
	return caller.replace(/^at /, "").replace(/\(.*\/src\//, "(");
};

// Attributes time in player.formatAll to the line that called it, since async boundaries hide callers in CPU profiles
const instrumentFormatAll = (): Undo => {
	const original = playerFormat.formatAll;
	const spy = vi
		.spyOn(playerFormat, "formatAll")
		.mockImplementation((...args) =>
			timeAsync(`formatAll <- ${callerSite()}`, () => original(...args)),
		);
	return () => {
		spy.mockRestore();
	};
};

const instrument = (): Undo => {
	const undos = [
		wrapAsync("trade.betweenAiTeams", betweenAiTeams),
		wrapAsync("freeAgents.autoSign", autoSign),
		wrapAsync("freeAgents.decreaseDemands", decreaseDemands),
		wrapAsync("team.updateClinchedPlayoffs", updateClinchedPlayoffs),
		wrapAsync("draft.runPicks", runPicks),
		wrapAsync("player.develop", develop),
	];
	if (env.PROFILE_FORMAT_ALL) {
		undos.push(instrumentFormatAll());
	}
	return () => {
		for (const undo of undos) {
			undo();
		}
	};
};

// The whole simulation runs on one thread in a fixed order, so seeding Math.random makes every run play exactly the same seasons. Without this, run to run differences in trades and injuries swamp small performance changes.
export const seedMathRandom = (seed: number): Undo => {
	const original = Math.random;
	Math.random = makeSeededRandom(seed);
	return () => {
		Math.random = original;
	};
};

const startCpuProfile = async () => {
	const outputPath = env.PROFILE_CPU;
	if (!outputPath) {
		return async () => {};
	}
	const { startCpuProfile: start } = (await import(
		/* @vite-ignore */ CPU_PROFILE_MODULE
	)) as CpuProfileModule;
	return start(outputPath);
};

// Summarizes the simulated results, so two runs with the same seed can be checked for being identical. Covers standings, rosters and ratings, so a change to AI decisions shows up even if it doesn't change any records.
export const getFingerprint = async () => {
	const teamSeasons = await idb.cache.teamSeasons.getAll();
	const players = await idb.cache.players.getAll();
	const records = teamSeasons.map(
		(ts) => `${ts.season}:${ts.tid}:${ts.won}-${ts.lost}`,
	);
	const rosters = players.map(
		(p) => `${p.pid}:${p.tid}:${last(p.ratings).ovr}`,
	);
	return hashString31([...records, ...rosters].join(",")).toString(16);
};

const printTimings = (numSeasons: number, totalMs: number) => {
	const rows = [...timings.entries()]
		.sort((a, b) => b[1].ms - a[1].ms)
		.map(([label, { calls, ms }]) => ({
			label,
			calls,
			totalMs: Math.round(ms),
			pct: `${((100 * ms) / totalMs).toFixed(1)}%`,
		}));

	console.log(
		`\n[simProfile] sport=football seasons=${numSeasons} season=${g.get("season")} total=${Math.round(totalMs)}ms`,
	);
	console.table(rows);
};

// Wall time depends on what else the machine is running, and several sessions share this one, so two runs are compared by the CPU time of this process
const MICROS_PER_MS = 1000;
const cpuNow = () => nodeProcess?.cpuUsage();
const cpuMsSince = (start: CpuUsage | undefined) => {
	const used = nodeProcess?.cpuUsage(start) ?? { user: 0, system: 0 };
	return (used.user + used.system) / MICROS_PER_MS;
};

// Everything installed here is undone in finally, because vitest runs test files in a shared worker (isolate: false)
const runSeeded = async (numSeasons: number, seed: number) => {
	setTraitMode(readTraitMode());
	const undos = [
		instrument(),
		seedMathRandom(seed),
		setStaleRowChecks(false),
		() => setTraitMode("drawn"),
	];
	let stopCpuProfile = async () => {};
	try {
		stopCpuProfile = await startCpuProfile();
		const start = performance.now();
		const cpuStart = cpuNow();
		await createAndSim({
			numSeasons,
			afterCreate: () => {
				undos.push(wrapFlush());
			},
		});
		return { totalMs: performance.now() - start, cpuMs: cpuMsSince(cpuStart) };
	} finally {
		await stopCpuProfile();
		for (const undo of undos.reverse()) {
			undo();
		}
	}
};

// Creates a league, auto plays several seasons, and prints where the time went. Timings of nested functions overlap.
export const runSimProfile = async () => {
	const numSeasons = readIntEnv("PROFILE_SEASONS", DEFAULT_NUM_SEASONS);
	const seed = readIntEnv("PROFILE_SEED", DEFAULT_SEED);
	const { totalMs, cpuMs } = await runSeeded(numSeasons, seed);
	printTimings(numSeasons, totalMs);
	console.log(
		`[simProfile] seed=${seed} fingerprint=${await getFingerprint()} estimateCacheSize=${memoizedEstimate.size()}`,
	);
	console.log(`[simProfile] cpu=${Math.round(cpuMs)}ms`);
};
