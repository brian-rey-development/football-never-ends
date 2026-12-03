import { describe, expect, test } from "vitest";
import type { TeamStats } from "../../../common/types/team.ts";
import processStats from "./processStats.ts";

const teamRow = (values: Record<string, number>) =>
	new Proxy(
		{ gp: 1, ...values },
		{ get: (target, key: string) => target[key as keyof typeof target] ?? 0 },
	) as unknown as TeamStats;

describe("team advanced stats", () => {
	test("offense rates come from the team's own counters", () => {
		const row = processStats(
			teamRow({ drb: 10, drbEpa: 1.5, oppDrb: 10, oppDrbEpa: -2 }),
			["drbEpaPer"],
			false,
		);
		expect(row.drbEpaPer).toBeCloseTo(0.15, 10);
	});

	test("opponent rates come from the opponent counters", () => {
		const row = processStats(
			teamRow({ drb: 10, drbEpa: 1.5, oppDrb: 10, oppDrbEpa: -2 }),
			["oppDrbEpaPer", "oppCpoe"],
			false,
		);
		expect(row.oppDrbEpaPer).toBeCloseTo(-0.2, 10);
		expect(row.oppCpoe).toBeUndefined();
	});
});
