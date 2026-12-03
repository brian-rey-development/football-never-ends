import { describe, expect, test } from "vitest";
import type { DraftedPlayer } from "@fne/football";
import { bestCareer, firstTeams, honorsText, isActive } from "./model.ts";

const NO_HONORS = { mvp: 0, roy: 0, allLeague: 0, hof: false };

const drafted = (
	pid: number,
	av: number,
	extra: Partial<DraftedPlayer> = {},
): DraftedPlayer => ({
	pid,
	name: `P${pid}`,
	pos: "QB",
	draftYear: 2026,
	round: 1,
	pick: pid,
	tid: 0,
	originalTid: 0,
	ageAtDraft: 22,
	status: { kind: "active", tid: 0 },
	ovr: undefined,
	seasons: 1,
	gp: 10,
	av,
	keyStats: "",
	honors: NO_HONORS,
	...extra,
});

describe("draft history", () => {
	test("writes honors, most important first", () => {
		expect(honorsText(NO_HONORS)).toBe("");
		expect(honorsText({ mvp: 2, roy: 1, allLeague: 3, hof: true })).toBe(
			"Hall of Fame, 2× MVP, Rookie of the Year, 3× All-League",
		);
	});

	test("finds the best career, earlier pick on a tie", () => {
		const players = [drafted(1, 5), drafted(2, 9), drafted(3, 9)];
		expect(bestCareer(players)?.pid).toBe(2);
		expect(bestCareer([drafted(1, 0)])).toBeUndefined();
	});

	test("counts active players and first-team selections", () => {
		const retired = drafted(1, 3, {
			status: { kind: "retired", year: 2030 },
			honors: { ...NO_HONORS, allLeague: 2 },
		});
		expect(isActive(retired)).toBe(false);
		expect(firstTeams([retired, drafted(2, 1)])).toBe(2);
	});
});
