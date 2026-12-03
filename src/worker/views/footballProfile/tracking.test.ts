import { describe, expect, test } from "vitest";
import { getPositionConfig } from "@fne/football";
import { isTrackedSeason, leadFor, visibleGroups } from "./tracking.ts";

const QB = getPositionConfig("QB")!;
const CB = getPositionConfig("CB")!;

const metricKeys = (groups: ReturnType<typeof visibleGroups>) =>
	groups.flatMap(([, defs]) => defs.map((def) => def.key));

describe("profile in a season before tracking", () => {
	test("a league season is tracked once any game recorded advanced stats", () => {
		expect(isTrackedSeason({ gp: 400 })).toBe(false);
		expect(isTrackedSeason({ gp: 400, advGp: 120 })).toBe(true);
	});

	test("expected points metrics are hidden and empty groups dropped", () => {
		const groups = visibleGroups(QB.groups, false);
		expect(metricKeys(groups)).not.toContain("cpoe");
		expect(metricKeys(groups)).not.toContain("epaPerDropback");
		expect(visibleGroups(CB.groups, false).map(([name]) => name)).not.toContain(
			"Coverage",
		);
		expect(metricKeys(visibleGroups(CB.groups, false))).not.toContain(
			"covEpaPerTgt",
		);
		expect(metricKeys(visibleGroups(CB.groups, false))).toContain("ballPg");
	});

	test("the quarterback chart keeps completion rate against ANY/A", () => {
		const lead = leadFor(QB, false);
		expect(lead.kind === "scatter" && [lead.x.key, lead.y.key]).toEqual([
			"cmpPct",
			"anya",
		]);
		const tracked = leadFor(QB, true);
		expect(
			tracked.kind === "scatter" && [tracked.x.key, tracked.y.key],
		).toEqual(["cpoe", "epaPerDropback"]);
	});
});
