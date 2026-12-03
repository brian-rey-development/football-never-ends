import { expect, test } from "vitest";
import { lowerIsBetter } from "./lowerIsBetter.ts";

test("allowing less in coverage and to opponents ranks as better", () => {
	const allowed = [
		"covCmp",
		"covCmpPct",
		"covYds",
		"covEpa",
		"covEpaPer",
		"oppDrbEpa",
		"oppDrbEpaPer",
		"oppDrbSuccPct",
		"oppCpoe",
		"oppRusEpa",
		"oppRusEpaPer",
		"oppRusSuccPct",
		"oppRusExplPct",
		"oppFgoe",
	];
	expect(allowed.filter((key) => !lowerIsBetter.has(key))).toEqual([]);
	expect(lowerIsBetter.has("drbEpaPer")).toBe(false);
});
