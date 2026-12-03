import { describe, expect, test } from "vitest";
import { markerPlaces } from "./bulletMath.ts";

describe("markerPlaces", () => {
	test("markers far apart are centred on their ticks, and one at an edge turns inward", () => {
		expect(markerPlaces([30, 60, 97])).toEqual([
			{ anchor: "middle", row: 0 },
			{ anchor: "middle", row: 0 },
			{ anchor: "end", row: 0 },
		]);
	});

	test("a floor just under the cap turns its label left and the cap turns right", () => {
		expect(markerPlaces([82, 91])).toEqual([
			{ anchor: "end", row: 0 },
			{ anchor: "start", row: 0 },
		]);
	});

	test("a marker squeezed between two close neighbours drops to the second row, whatever the input order", () => {
		expect(markerPlaces([60, 50, 55])).toEqual([
			{ anchor: "start", row: 0 },
			{ anchor: "end", row: 0 },
			{ anchor: "middle", row: 1 },
		]);
	});
});
