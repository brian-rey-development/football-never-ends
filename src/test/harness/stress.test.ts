import { assert, describe, test } from "vitest";
import { footballOverrides } from "../../common/defaultGameAttributes.ts";
import { evaluateStress } from "./balanceGate.ts";
import { formatRows, gateFailures } from "./effectGate.ts";
import { harnessResultsDir, loadResults } from "./loadResults.ts";
import { rowsForProfile } from "./profileRows.ts";

const dir = harnessResultsDir();

// Needs runs from pnpm gm-harness --modes extreme --seeds 1-3 --seasons 5, next to the feature off runs of the same seeds and seasons
describe.skipIf(dir === undefined)("extreme trait stress", () => {
	test("no team passes the cap or the roster floor and neither side runs away", async () => {
		const { extreme, off } = await loadResults(dir!);
		if (extreme.length === 0) {
			console.log("[stress] no extreme runs in the results, nothing to check");
			return;
		}
		const limits = {
			minContract: footballOverrides.minContract!,
			minRosterSize: footballOverrides.minRosterSize!,
		};
		const rows = rowsForProfile(evaluateStress(extreme, off, limits));
		console.log(`[stress] ${extreme.length} extreme runs\n${formatRows(rows)}`);
		assert.deepStrictEqual(
			gateFailures(rows).map((row) => row.id),
			[],
			formatRows(rows),
		);
	});
});
