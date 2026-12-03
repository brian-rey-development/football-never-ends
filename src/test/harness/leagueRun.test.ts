import { afterAll, assert, describe, test } from "vitest";
import { cleanup } from "../smoke-helpers.ts";
import { runLeague, writeRunResult } from "./leagueRun.ts";
import { EXPECTED } from "../../../tools/gm-harness/neutralityParse.ts";
import type { TraitMode } from "../../worker/core/executive/testing/internals.ts";

const env =
	(globalThis as { process?: { env: Record<string, string | undefined> } })
		.process?.env ?? {};

const TIMEOUT_MS = 60 * 60 * 1000;
const DEFAULT_SEASONS = 10;
const SNAPSHOT_SEASONS = [3, 5, 10];
const PROFILE_BASELINE_SEED = 1;
const PROFILE_BASELINE_SEASONS = 3;

const MODES: readonly TraitMode[] = ["drawn", "off", "extreme"];

const SCORECARD_ON = "1";
const TURNOVER_ON = "1";

const readMode = (): TraitMode =>
	MODES.find((mode) => mode === env.GM_MODE) ?? "drawn";

// Driven by tools/gm-harness/run.ts, one league per process because module level caches survive a league
describe.skipIf(env.GM_HARNESS_OUT === undefined)("harness league", () => {
	test(
		"plays one seeded league and writes the result",
		{ timeout: TIMEOUT_MS },
		async () => {
			const seasons = Number(env.GM_SEASONS ?? DEFAULT_SEASONS);
			const result = await runLeague({
				seed: Number(env.GM_SEED ?? PROFILE_BASELINE_SEED),
				seasons,
				mode: readMode(),
				snapshotSeasons: SNAPSHOT_SEASONS.filter((k) => k <= seasons),
				collectScorecard: env.GM_SCORECARD === SCORECARD_ON,
				turnover: env.GM_TURNOVER === TURNOVER_ON,
			});
			await writeRunResult(env.GM_HARNESS_OUT!, result);
		},
	);
	afterAll(cleanup);
});

// Run with GM_HARNESS_VERIFY=1. The profile baseline was recorded by simProfile, which plays the seasons in one call, so equality shows that stepping season by season and taking snapshots changes nothing.
describe.skipIf(env.GM_HARNESS_VERIFY === undefined)("harness fidelity", () => {
	test(
		"stepwise play with snapshots matches a single call",
		{ timeout: TIMEOUT_MS },
		async () => {
			const result = await runLeague({
				seed: PROFILE_BASELINE_SEED,
				seasons: PROFILE_BASELINE_SEASONS,
				mode: "off",
				snapshotSeasons: [PROFILE_BASELINE_SEASONS],
			});
			assert.strictEqual(
				result.fingerprint,
				EXPECTED.football[PROFILE_BASELINE_SEED],
			);
		},
	);
	afterAll(cleanup);
});
