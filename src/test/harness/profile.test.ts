import { afterAll, describe, test } from "vitest";
import { cleanup } from "../smoke-helpers.ts";
import { runLeague } from "./leagueRun.ts";

// Outside of src, so it can use Node types. The specifier is a variable so the web type check does not follow it.
const PROFILE_MODULE = "../../../tools/gm-harness/cpuProfile.ts";

const env =
	(globalThis as { process?: { env: Record<string, string | undefined> } })
		.process?.env ?? {};

const TIMEOUT_MS = 60 * 60 * 1000;
const DEFAULT_SEASONS = 3;

// Driven by tools/gm-harness/profile.ts. Records a V8 CPU profile of one feature off league, which is what every round pays for.
describe.skipIf(env.GM_PROFILE_OUT === undefined)("harness profile", () => {
	test("profiles one league", { timeout: TIMEOUT_MS }, async () => {
		const { startCpuProfile } = (await import(
			/* @vite-ignore */ PROFILE_MODULE
		)) as { startCpuProfile: (path: string) => Promise<() => Promise<void>> };
		const stop = await startCpuProfile(env.GM_PROFILE_OUT!);
		const seasons = Number(env.GM_SEASONS ?? DEFAULT_SEASONS);
		await runLeague({
			seed: Number(env.GM_SEED ?? 1),
			seasons,
			mode: "off",
			snapshotSeasons: [seasons],
		});
		await stop();
	});
	afterAll(cleanup);
});
