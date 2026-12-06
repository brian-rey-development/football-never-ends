import { describe, expect, test } from "vitest";
import type { RosterSlot } from "@fne/football";
import {
	INITIAL_FILTERS,
	canAfford,
	matchesSearch,
	rosterNeeds,
	type CapRules,
} from "./model.ts";

const RULES: CapRules = {
	space: 5000,
	minContract: 750,
	noCap: false,
	minimumOnly: false,
};

describe("canAfford", () => {
	test("allows asks within cap space and the minimum anywhere", () => {
		expect(canAfford(5000, RULES)).toBe(true);
		expect(canAfford(5002, RULES)).toBe(false);
		expect(canAfford(750, { ...RULES, space: -2000 })).toBe(true);
	});

	test("a league with no cap allows any ask", () => {
		expect(canAfford(40000, { ...RULES, noCap: true })).toBe(true);
	});

	test("the no free agents challenge allows only the minimum", () => {
		const rules = { ...RULES, noCap: true, minimumOnly: true };
		expect(canAfford(751, rules)).toBe(true);
		expect(canAfford(1000, rules)).toBe(false);
	});
});

const slot = (pos: string, fields: Partial<RosterSlot> = {}): RosterSlot => ({
	pos,
	name: pos,
	side: "offense",
	count: 5,
	target: 9,
	starters: 1,
	spending: 0,
	leagueSpending: 0,
	starterOvr: 60,
	ownStarterOvr: 60,
	...fields,
});

describe("rosterNeeds", () => {
	test("ignores depth a full roster would add", () => {
		expect(rosterNeeds([slot("QB", { count: 1 })])).toEqual([]);
	});

	test("lists missing starters first, then the widest gap to the league", () => {
		const slots = [
			slot("CB", { ownStarterOvr: 52 }),
			slot("QB", { ownStarterOvr: 40 }),
			slot("OL", { starters: 5, count: 3 }),
			slot("WR", { ownStarterOvr: 58 }),
		];
		expect(rosterNeeds(slots)).toEqual(["OL", "QB", "CB"]);
	});
});

describe("matchesSearch", () => {
	const player = { pos: "QB", name: "Marcus Hale" };

	test("matches a name part in any case, ignoring outer spaces", () => {
		expect(matchesSearch(player, { ...INITIAL_FILTERS, query: " hale " })).toBe(
			true,
		);
		expect(matchesSearch(player, { ...INITIAL_FILTERS, query: "smith" })).toBe(
			false,
		);
	});

	test("a position filter keeps only that position", () => {
		expect(matchesSearch(player, { ...INITIAL_FILTERS, pos: "QB" })).toBe(true);
		expect(matchesSearch(player, { ...INITIAL_FILTERS, pos: "WR" })).toBe(
			false,
		);
	});
});
