import { describe, expect, test } from "vitest";
import { chartKinds } from "./model.ts";

const season = (won?: number, statTeam?: number) => ({
	teams: [{ won, statTeam }, { won }],
});

describe("trade summary charts", () => {
	test("wait for a second season", () => {
		expect(chartKinds([season(5, 3), season()])).toEqual([]);
	});

	test("show AV only once the players who moved produced some", () => {
		expect(chartKinds([season(5, 0), season(9, 0)])).toEqual(["win"]);
		expect(chartKinds([season(5, 0), season(9, 4)])).toEqual(["win", "av"]);
	});
});
