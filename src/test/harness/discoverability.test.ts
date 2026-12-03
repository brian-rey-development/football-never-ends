import { assert, describe, test } from "vitest";
import {
	archetypeAccuracy,
	evaluateDiscoverability,
	GATE_SEASON,
} from "./discoverabilityGate.ts";
import { formatRows, gateFailures } from "./effectGate.ts";
import { harnessResultsDir, loadResults } from "./loadResults.ts";
import { rowsForProfile } from "./profileRows.ts";

const dir = harnessResultsDir();

describe.skipIf(dir === undefined)("discoverability gate", () => {
	test("each trait and the archetype can be read from public evidence", async () => {
		const { drawn } = await loadResults(dir!);
		const rows = rowsForProfile(evaluateDiscoverability(drawn));
		const { confusion } = archetypeAccuracy(drawn, GATE_SEASON);
		console.log(
			`[discoverability] ${drawn.length} drawn runs\n${formatRows(rows)}\nconfusion at season ${GATE_SEASON} (true label, then guess)\n${JSON.stringify(confusion, null, 1)}`,
		);
		const failing = gateFailures(rows).map((row) => row.id);
		assert.deepStrictEqual(failing, [], formatRows(rows));
	});
});
