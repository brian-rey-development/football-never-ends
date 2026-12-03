import { describe, expect, test } from "vitest";
import { seasonMarkers } from "./markers.ts";

describe("seasonMarkers", () => {
	test("marks every flagged season with the same symbol and name", () => {
		expect(seasonMarkers([false, true, true, false, true], "Title")).toEqual([
			{ index: 1, label: "Title", shape: "diamond" },
			{ index: 2, label: "Title", shape: "diamond" },
			{ index: 4, label: "Title", shape: "diamond" },
		]);
	});

	test("marks nothing when no season is flagged", () => {
		expect(seasonMarkers([false, false], "Title")).toEqual([]);
	});
});
