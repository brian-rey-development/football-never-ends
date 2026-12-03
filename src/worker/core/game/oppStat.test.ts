import { expect, test } from "vitest";
import { hasOppStat } from "./oppStat.ts";

test("an advanced stat starts its opponent version on a season row made before the upgrade", () => {
	const row: Record<string, unknown> = { pss: 300, oppPss: 280, drbEpa: 0 };
	expect(hasOppStat(row, "drbEpa", "oppDrbEpa")).toBe(true);
	expect(row.oppDrbEpa).toBe(0);
});

test("other stats without an opponent version are still skipped", () => {
	const row: Record<string, unknown> = { gs: 11 };
	expect(hasOppStat(row, "gs", "oppGs")).toBe(false);
	expect(row).not.toHaveProperty("oppGs");
});
