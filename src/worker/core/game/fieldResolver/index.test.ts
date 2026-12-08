import { afterEach, expect, test, vi } from "vitest";
import type { PlayerGameSim, PlayersOnField } from "@fne/football/sim";
import {
	genLeague,
	initGameSim,
} from "../../../../test/engine/calibrationLeague.ts";
import { createFieldResolver } from "./index.ts";
import { laneOf, sideOf } from "./result.ts";
import { defenseSlots, offenseSlots } from "./slots.ts";

const TIMEOUT_MS = 120_000;

let nextId = 0;
const squad = (pos: string, count: number) =>
	Array.from({ length: count }, () => ({ id: ++nextId, pos }) as PlayerGameSim);

const offense = (rb: number, wr: number, te: number): PlayersOnField => ({
	QB: squad("QB", 1),
	RB: squad("RB", rb),
	WR: squad("WR", wr),
	TE: squad("TE", te),
	OL: squad("OL", 5),
});

const defense = (
	dl: number,
	lb: number,
	cb: number,
	s: number,
): PlayersOnField => ({
	DL: squad("DL", dl),
	LB: squad("LB", lb),
	CB: squad("CB", cb),
	S: squad("S", s),
});

afterEach(() => {
	vi.restoreAllMocks();
});

test.each([
	offense(1, 3, 1),
	offense(2, 2, 1),
	offense(2, 1, 2),
	offense(0, 5, 0),
])("fields eleven different players on offense", (field) => {
	expect(new Set(offenseSlots(field)).size).toBe(11);
});

test.each([
	defense(4, 2, 3, 2),
	defense(3, 4, 2, 2),
	defense(4, 3, 2, 2),
	defense(4, 2, 0, 5),
])("fields eleven different players on defense", (field) => {
	const slots = defenseSlots(field);
	expect(new Set(slots).size).toBe(11);
	expect(slots.every((p) => p !== undefined)).toBe(true);
});

test("a three man front rushes its last linebacker from the fourth spot", () => {
	const field = defense(3, 4, 2, 2);
	expect(defenseSlots(field)[3]).toBe(field.LB!.at(-1));
});

test("two tight ends put the second one at the flanker spot", () => {
	const field = offense(2, 1, 2);
	const slots = offenseSlots(field);
	expect([slots[3], slots[4], slots[5]]).toEqual([
		field.TE![1],
		field.RB![1],
		field.TE![0],
	]);
});

test("names the lane and the side from where the ball went", () => {
	expect([0, 2, -5, 9].map(laneOf)).toEqual([
		"middle",
		"rightGuard",
		"leftTackle",
		"rightEnd",
	]);
	expect([0, 3, -8, 8].map(sideOf)).toEqual([
		"middle",
		"middle",
		"left",
		"right",
	]);
});

const playOnField = async (seed: number) => {
	await genLeague();
	const kinds = new Set<string>();
	const resolver = createFieldResolver({
		seed,
		playbooks: ["proStyle", "airRaid"],
		onSnap: (outcome) => kinds.add(outcome.kind),
	});
	const { sim } = await initGameSim([0, 1], true, undefined, resolver);
	return { result: sim.run(), kinds };
};

test(
	"a whole game runs to the end on the field and its yards add up",
	async () => {
		const { result, kinds } = await playOnField(1);
		for (const t of result.team) {
			const sum = (key: string) =>
				t.player.reduce((total, p) => total + (p.stat[key] ?? 0), 0);
			expect(sum("recYds")).toBe(sum("pssYds"));
			expect(sum("rec")).toBe(sum("pssCmp"));
			expect(sum("pss")).toBeGreaterThan(10);
		}
		expect(kinds).toContain("run");
		expect(kinds).toContain("complete");
		expect(kinds).toContain("incomplete");
	},
	TIMEOUT_MS,
);
