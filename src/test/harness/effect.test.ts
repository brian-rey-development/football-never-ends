import { assert, describe, test } from "vitest";
import { evaluateEffect, formatRows, gateFailures } from "./effectGate.ts";
import { toGmRecords } from "./gmRecords.ts";
import { harnessResultsDir, loadResults } from "./loadResults.ts";
import { rowsForProfile } from "./profileRows.ts";

const dir = harnessResultsDir();

// Run through pnpm gm-harness, which sets GM_HARNESS_RESULTS. The thresholds live in effectGate.ts and are fixed ahead of any result.
describe.skipIf(dir === undefined)("effect gate", () => {
	test("each trait and each archetype moves its intended behavior", async () => {
		const { drawn } = await loadResults(dir!);
		const rows = rowsForProfile(evaluateEffect(toGmRecords(drawn)));
		console.log(`[effect] ${drawn.length} drawn runs\n${formatRows(rows)}`);
		const failing = gateFailures(rows).map((row) => row.id);
		assert.deepStrictEqual(failing, [], formatRows(rows));
	});
});
