import { describe, expect, test } from "vitest";
import { defenseSpots, offenseSpots } from "./formation.ts";

const PLAYERS = 11;

describe("formation", () => {
	test.each(["00", "01", "10", "11", "12", "13", "21", "22", "23", "32"])(
		"%s personnel puts eleven on offense",
		(key) => {
			expect(offenseSpots(key)).toHaveLength(PLAYERS);
		},
	);

	test.each(["4-3-4", "4-2-5", "3-4-4", "3-3-5", "4-1-6", "5-3-3", "6-3-2"])(
		"%s puts eleven on defense",
		(key) => {
			expect(defenseSpots(key)).toHaveLength(PLAYERS);
		},
	);

	test("unknown keys fall back to a full formation", () => {
		expect(offenseSpots(undefined)).toHaveLength(PLAYERS);
		expect(offenseSpots("x")).toHaveLength(PLAYERS);
		expect(offenseSpots("55")).toHaveLength(PLAYERS);
		expect(defenseSpots("4-4-4")).toHaveLength(PLAYERS);
		expect(defenseSpots(undefined)).toHaveLength(PLAYERS);
	});

	test("every spot stays on the field width", () => {
		const spots = [...offenseSpots("10"), ...defenseSpots("4-1-6")];
		expect(spots.every((s) => s.y > 0 && s.y < 1)).toBe(true);
	});

	test("one quarterback, offense behind the line and defense across it", () => {
		const offense = offenseSpots("12");
		expect(offense.filter((s) => s.role === "qb")).toHaveLength(1);
		expect(offense.every((s) => s.dx < 0)).toBe(true);
		expect(defenseSpots("4-3-4").every((s) => s.dx > 0)).toBe(true);
	});
});
