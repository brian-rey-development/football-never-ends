import { assert, describe, test } from "vitest";
import { selfTimeByCategory, type CpuProfile } from "./profileSummary.ts";

const frame = (id: number, url: string, functionName = "f") => ({
	id,
	callFrame: { functionName, url },
});

const PROFILE: CpuProfile = {
	nodes: [
		frame(1, "file:///x/src/worker/core/GameSim.football/index.ts"),
		frame(2, "file:///x/src/worker/core/player/teamPerception.ts"),
		frame(3, ""),
		frame(4, "", "(garbage collector)"),
		frame(5, "file:///x/src/worker/core/somethingNew.ts"),
	],
	samples: [1, 1, 2, 3, 4, 5],
	timeDeltas: [1000, 1000, 2000, 1000, 1000, 2000],
};

describe("selfTimeByCategory", () => {
	test("adds up self time by what the file is for, largest first", () => {
		const rows = selfTimeByCategory(PROFILE);
		assert.deepStrictEqual(
			rows.map((row) => [row.name, row.ms]),
			[
				["game loop (GameSim, core/game)", 2],
				["scouting and team perception", 2],
				["other engine code", 2],
				["node and V8 internals", 1],
				["garbage collector", 1],
			].sort((a, b) => Number(b[1]) - Number(a[1])),
		);
	});

	test("shares add up to one", () => {
		const total = selfTimeByCategory(PROFILE).reduce(
			(sum, row) => sum + row.share,
			0,
		);
		assert.closeTo(total, 1, 1e-9);
	});
});
