import { assert, describe, test } from "vitest";
import { footballOverrides } from "../../common/defaultGameAttributes.ts";
import { evaluateBalance } from "./balanceGate.ts";
import { formatRows, gateFailures } from "./effectGate.ts";
import { harnessResultsDir, loadResults } from "./loadResults.ts";
import { rowsForProfile } from "./profileRows.ts";

const dir = harnessResultsDir();

describe.skipIf(dir === undefined)("balance gate", () => {
	test("the feature keeps the league balanced against feature off and the NFL", async () => {
		const { drawn, off, nfl } = await loadResults(dir!);
		const limits = {
			minContract: footballOverrides.minContract!,
			minRosterSize: footballOverrides.minRosterSize!,
		};
		const rows = rowsForProfile(evaluateBalance(drawn, off, nfl, limits));
		console.log(
			`[balance] ${drawn.length} drawn and ${off.length} off runs\n${formatRows(rows)}`,
		);
		const failing = gateFailures(rows).map((row) => row.id);
		assert.deepStrictEqual(failing, [], formatRows(rows));
	});
});
