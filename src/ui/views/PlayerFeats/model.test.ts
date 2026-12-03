import { describe, expect, test } from "vitest";
import { featText, gameTypeText } from "./model.ts";

describe("featText", () => {
	test("lists only the stats the player recorded, singular for one", () => {
		const text = featText({ stats: { sks: 3, defInt: 0, rusTD: 1 } }, [
			"sks",
			"defInt",
			"rusTD",
		]);
		expect(text).not.toMatch(/interception/i);
		expect(text).toMatch(/^3 /);
		expect(text).not.toMatch(/1 \S+ touchdowns/);
	});
});

describe("gameTypeText", () => {
	test("names only games outside the regular season", () => {
		expect(gameTypeText("regularSeason")).toBe("");
		expect(gameTypeText("playoffs")).toBe("Playoffs");
	});
});
