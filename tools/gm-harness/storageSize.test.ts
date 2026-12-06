import { assert, describe, test } from "vitest";
import {
	dropBoxScoreZeros,
	dropPlayerStats,
	dropZeros,
	report,
} from "./storageSize.ts";

describe("dropZeros", () => {
	test("drops zero stats and keeps zero identity fields", () => {
		assert.deepEqual(dropZeros({ tid: 0, season: 2016, pts: 0, yds: 12 }), {
			tid: 0,
			season: 2016,
			yds: 12,
		});
	});

	test("keeps non-numeric and non-zero values", () => {
		assert.deepEqual(dropZeros({ playoffs: false, name: "", pts: 3 }), {
			playoffs: false,
			name: "",
			pts: 3,
		});
	});
});

describe("row transforms", () => {
	test("drops zeros from every stats row of a player", () => {
		const out = dropPlayerStats({
			pid: 1,
			stats: [{ season: 2016, tid: 0, gp: 1, pssYds: 0 }],
		});
		assert.deepEqual(out.stats, [{ season: 2016, tid: 0, gp: 1 }]);
	});

	test("drops zeros from the team and player objects of a box score", () => {
		const out = dropBoxScoreZeros({
			gid: 0,
			teams: [{ tid: 0, pts: 0, players: [{ pid: 0, rus: 0, rusYds: 4 }] }],
		});
		assert.deepEqual(out.teams, [{ tid: 0, players: [{ pid: 0, rusYds: 4 }] }]);
	});
});

describe("report", () => {
	test("dropping zeros shrinks the stat parts and the league by the same bytes", () => {
		const zeros = Object.fromEntries(
			Array.from({ length: 40 }, (_, i) => [`stat${i}`, 0]),
		);
		const r = report({
			players: [{ pid: 1, stats: [{ season: 2016, tid: 0, ...zeros }] }],
			teams: [{ tid: 0 }],
		});
		const saved = r.playerStats.stored.raw - r.playerStats.dropped.raw;
		assert.isAbove(saved, 0);
		assert.strictEqual(r.league.stored.raw - r.league.dropped.raw, saved);
		assert.strictEqual(r.teamStats.stored.rows, 0);
	});
});
