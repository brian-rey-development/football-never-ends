import { afterAll, describe, test } from "vitest";
import "fake-indexeddb/auto";
import { PHASE } from "../../common/constants.ts";
import { STORE_NAMES } from "../../common/storeDefs.ts";
import { idb } from "../../worker/db/idb.ts";
import { setStaleRowChecks } from "../../worker/db/CacheIndexes.ts";
import { startAutoPlay } from "../../worker/core/league/autoPlay.ts";
import { seedMathRandom } from "../simProfile.ts";
import { cleanup, createSimLeague } from "../smoke-helpers.ts";

const env =
	(globalThis as { process?: { env: Record<string, string | undefined> } })
		.process?.env ?? {};

const TIMEOUT_MS = 4 * 60 * 60 * 1000;
const DEFAULT_SEASONS = 10;
const STARTING_SEASON = 2016;
const SIZE_MODULE = "../../../tools/gm-harness/storageSize.ts";

type Sizing = {
	writeDumps: (
		path: string,
		stores: Record<string, readonly Record<string, unknown>[]>,
	) => Promise<void>;
	writeReport: (
		path: string,
		stores: Record<string, readonly Record<string, unknown>[]>,
	) => Promise<void>;
};

// Measures how much of a league zero-valued stat keys take, and writes the report to STORAGE_SIZE_OUT. Run on its own, since it plays ten seasons with the college league on.
describe.skipIf(env.STORAGE_SIZE_OUT === undefined)("storage size", () => {
	test(
		"sizes a played league with and without zero stats",
		{ timeout: TIMEOUT_MS },
		async () => {
			const undos = [seedMathRandom(1), setStaleRowChecks(false)];
			await createSimLeague();
			const seasons = Number(env.STORAGE_SIZE_SEASONS ?? DEFAULT_SEASONS);
			await startAutoPlay(STARTING_SEASON + seasons, PHASE.PRESEASON, {});
			await idb.cache.flush();
			const stores: Record<string, readonly Record<string, unknown>[]> = {};
			for (const name of STORE_NAMES) {
				stores[name] = await idb.league.getAll(name);
			}
			const { writeReport, writeDumps } = (await import(
				/* @vite-ignore */ SIZE_MODULE
			)) as Sizing;
			await writeReport(env.STORAGE_SIZE_OUT!, stores);
			if (env.STORAGE_SIZE_DUMP !== undefined) {
				await writeDumps(env.STORAGE_SIZE_DUMP, stores);
			}
			undos.forEach((undo) => undo());
		},
	);
	afterAll(cleanup);
});
