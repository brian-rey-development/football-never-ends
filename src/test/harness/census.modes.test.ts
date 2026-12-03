import { describe, test } from "vitest";
import { census, formatCensus } from "./census.ts";
import { harnessResultsDir, loadResults } from "./loadResults.ts";

const dir = harnessResultsDir();

// Run through pnpm gm-harness -- --census. It reports and never fails, because the plan's event counts are estimates this run replaces.
describe.skipIf(dir === undefined)("census", () => {
	test("reports how many events a GM makes per season in each mode", async () => {
		const { drawn, off, extreme } = await loadResults(dir!);
		for (const [mode, runs] of [
			["drawn", drawn],
			["off", off],
			["extreme", extreme],
		] as const) {
			if (runs.length > 0) {
				console.log(
					`\n[census] ${mode}, ${runs.length} runs\n${formatCensus(census(runs))}`,
				);
			}
		}
	});
});
