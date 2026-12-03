import { assert, describe, test } from "vitest";
import { formatRows, gateFailures } from "./effectGate.ts";
import { evaluateGmTrades } from "./gmTradesGate.ts";
import { harnessResultsDir, loadResults } from "./loadResults.ts";

const dir = harnessResultsDir();

// Run through pnpm gm-harness, which sets GM_HARNESS_RESULTS. The targets print as reports. The rules the code enforces fail the round when a league breaks one, and the turnover ones need leagues played with --turnover.
describe.skipIf(dir === undefined)(
	"trade intent and GM turnover report",
	() => {
		test("no league breaks a rule of trade intent or GM turnover", async () => {
			const { drawn } = await loadResults(dir!);
			const rows = evaluateGmTrades(drawn);
			console.log(`[gmTrades] ${drawn.length} drawn runs\n${formatRows(rows)}`);
			const failing = gateFailures(rows).map((row) => row.id);
			assert.deepStrictEqual(failing, [], formatRows(rows));
		});
	},
);
