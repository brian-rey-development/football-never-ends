import { assert, describe, test } from "vitest";
import { formatRows, gateFailures } from "./effectGate.ts";
import { harnessResultsDir, loadResults } from "./loadResults.ts";
import { evaluateStrategy } from "./strategyGate.ts";

const dir = harnessResultsDir();

// Run through pnpm gm-harness, which sets GM_HARNESS_RESULTS. The targets live in strategyGate.ts.
describe.skipIf(dir === undefined)("strategy gate", () => {
	test("strategy moves with the record and reaches rosters, payrolls and the cap", async () => {
		const { drawn, off } = await loadResults(dir!);
		const rows = evaluateStrategy(drawn);
		console.log(`[strategy] ${drawn.length} drawn runs\n${formatRows(rows)}`);
		if (off.length > 0) {
			console.log(
				`[strategy] ${off.length} off runs, for reference\n${formatRows(evaluateStrategy(off))}`,
			);
		}
		const failing = gateFailures(rows).map((row) => row.id);
		assert.deepStrictEqual(failing, [], formatRows(rows));
	});
});
