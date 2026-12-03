import { expect, test } from "vitest";
import { sumBoxScoreStats } from "./getPlayers.ts";

test("a stat left out of a box score counts as zero in series sums", () => {
	const totals: Record<string, unknown> = {};
	sumBoxScoreStats(totals, { pss: 30, drb: 32 }, ["pss", "drb"]);
	sumBoxScoreStats(totals, { pss: 25 }, ["pss", "drb"]);
	expect(totals).toEqual({ pss: 55, drb: 32 });
});
