import { describe, expect, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type {
	GmExecutive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { repairFounding } from "./founding.ts";

const gm = (eid: number, start: TenureMark) =>
	({
		eid,
		role: "gm",
		tenures: [{ tid: eid, start }],
	}) as unknown as GmExecutive;

const LATE = { season: 2026, phase: PHASE.DRAFT, eventEid: 40 };

describe("founding GMs", () => {
	test("GMs met after the regular season are moved back to its preseason", () => {
		const fixed = repairFounding([gm(1, LATE), gm(2, LATE)]);
		expect(fixed.map((e) => e.tenures[0]!.start)).toEqual([
			{ season: 2026, phase: PHASE.PRESEASON },
			{ season: 2026, phase: PHASE.PRESEASON },
		]);
	});

	test("a later replacement keeps its own start", () => {
		const later = { season: 2027, phase: PHASE.REGULAR_SEASON, eventEid: 90 };
		const fixed = repairFounding([gm(1, LATE), gm(2, later)]);
		expect(fixed.map((e) => e.eid)).toEqual([1]);
	});

	test("GMs already starting at the preseason are left alone", () => {
		const start = { season: 2026, phase: PHASE.PRESEASON };
		expect(repairFounding([gm(1, start), gm(2, start)])).toEqual([]);
	});
});
