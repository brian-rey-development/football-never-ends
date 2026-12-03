import { describe, expect, test } from "vitest";
import {
	MAX_STEPS,
	impactScore,
	positionChanges,
	stepsText,
	type ImpactPlayer,
} from "./impact.ts";

const player = (pid: number, pos: string, ovr: number): ImpactPlayer => ({
	pid,
	pos,
	ovr,
	range: undefined,
});

const ROSTER = [
	player(1, "QB", 70),
	player(2, "QB", 50),
	player(3, "RB", 60),
	player(4, "RB", 45),
];

describe("position changes", () => {
	test("an upgrade at a position is counted in steps of five points", () => {
		const [qb] = positionChanges(ROSTER, [], [player(9, "QB", 81)]);
		expect(qb?.steps).toBe(2);
		expect(stepsText(qb?.steps ?? 0)).toBe("+10");
	});

	test("a backup arriving behind the starter changes nothing", () => {
		const [rb] = positionChanges(ROSTER, [], [player(9, "RB", 55)]);
		expect(rb?.steps).toBe(0);
	});

	test("losing the starter drops the best player to the backup", () => {
		const [qb] = positionChanges(ROSTER, [1], []);
		expect(qb?.steps).toBe(-4);
		expect(stepsText(qb?.steps ?? 0)).toBe("−20");
	});

	test("a starter swapped for a lesser one at the same position reads as a loss", () => {
		const [rb] = positionChanges(ROSTER, [3], [player(9, "RB", 50)]);
		expect(rb?.steps).toBe(-2);
	});

	test("a position with no players on the roster is capped at the largest step", () => {
		const [k] = positionChanges(ROSTER, [], [player(9, "K", 40)]);
		expect(k?.steps).toBe(MAX_STEPS);
	});

	test("the biggest moves come first and the score sums them", () => {
		const changes = positionChanges(ROSTER, [3], [player(9, "QB", 76)]);
		expect(changes.map((c) => c.pos)).toEqual(["RB", "QB"]);
		expect(impactScore(changes)).toBe(-3 + 1);
	});
});
