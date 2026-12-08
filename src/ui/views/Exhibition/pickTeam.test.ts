import { expect, test } from "vitest";
import type { ExhibitionTeam } from "../../../common/exhibitionTypes.ts";
import { pickTeam } from "./matchup.ts";

const teams = [{ tid: 0 }, { tid: 1 }] as ExhibitionTeam[];

test("a random pick leaves the other side its team", () => {
	for (let i = 0; i < 40; i += 1) {
		expect(pickTeam(teams, "random", undefined, 0).tid).toBe(1);
	}
});

test("choosing a team by hand may still match the other side", () => {
	expect(pickTeam(teams, 0, undefined, 0).tid).toBe(0);
});
