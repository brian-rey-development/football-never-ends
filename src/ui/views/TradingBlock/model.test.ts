import { describe, expect, test } from "vitest";
import { picked, withPicked } from "./model.ts";

const ASSETS = {
	draftPicks: false,
	prospects: true,
	bestCurrentPlayers: false,
};

describe("trading block wants", () => {
	test("picking the best current players drops prospects", () => {
		const next = withPicked("assets", ASSETS, [
			"prospects",
			"bestCurrentPlayers",
		]);
		expect(picked(next)).toEqual(["bestCurrentPlayers"]);
	});

	test("positions can be combined freely", () => {
		const next = withPicked("positions", { QB: true, WR: false }, ["QB", "WR"]);
		expect(picked(next)).toEqual(["QB", "WR"]);
	});
});
