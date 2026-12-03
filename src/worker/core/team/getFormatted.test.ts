import { assert, beforeAll, describe, test } from "vitest";
import { assert as typeAssert, type IsExact } from "conditional-type-checks";
import { mockIDBLeague, resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import playerGenerate from "../player/generate.ts";
import teamGenerate from "./generate.ts";
import genSeasonRow from "./genSeasonRow.ts";
import genStatsRow from "./genStatsRow.ts";
import { getFormatted } from "./getFormatted.ts";
import { getFormattedAll } from "./getFormatted.ts";

beforeAll(async () => {
	resetG();
	g.setWithoutSavingToDB("season", 2013);
	const teamsDefault = helpers.getTeamsDefault();
	await resetCache({
		players: [playerGenerate(4, 30, 2010, true)],
		teams: teamsDefault.map(teamGenerate),
		teamSeasons: teamsDefault.map((t) => genSeasonRow(t)),
		teamStats: teamsDefault.map((t) => genStatsRow(t.tid)),
	});

	const teamStats = await idb.cache.teamStats.indexGet(
		"teamStatsByPlayoffsTid",
		[false, 4],
	);

	if (!teamStats) {
		throw new Error("Missing teamStats");
	}

	teamStats.gp = 10;
	teamStats.pssCmp = 50;
	teamStats.pss = 100;
	await idb.cache.teamStats.put(teamStats);
	const teamStats2 = genStatsRow(4, true);
	teamStats2.gp = 4;
	teamStats2.pssCmp = 12;
	teamStats2.pss = 120;
	await idb.cache.teamStats.add(teamStats2);
});

test("return requested info if tid/season match", async () => {
	const t = await getFormatted({
		attrs: ["tid", "abbrev"],
		seasonAttrs: ["season", "won", "payroll"],
		stats: ["gp", "pssCmp", "cmpPct"],
		tid: 4,
		season: g.get("season"),
	});

	if (!t) {
		throw new Error("Missing team");
	}

	assert(t.seasonAttrs.payroll > 0);
	assert.deepStrictEqual(t, {
		tid: 4,
		abbrev: "BAL",
		seasonAttrs: {
			season: g.get("season"),
			won: 0,
			payroll: t.seasonAttrs.payroll,
		},
		stats: {
			gp: 10,
			pssCmp: 50,
			cmpPct: 50,
			playoffs: false,
		},
	});
});

test("return an array if no team ID is specified", async () => {
	const teams = await getFormattedAll({
		attrs: ["tid", "abbrev"],
		seasonAttrs: ["season", "won"],
		stats: ["gp", "pssCmp", "cmpPct"],
		season: g.get("season"),
	});
	assert.strictEqual(teams.length, g.get("numTeams"));
	const t = teams[4];
	assert.deepStrictEqual(t, {
		tid: 4,
		abbrev: "BAL",
		seasonAttrs: {
			season: g.get("season"),
			won: 0,
		},
		stats: {
			gp: 10,
			pssCmp: 50,
			cmpPct: 50,
			playoffs: false,
		},
	});
});

test("return requested info if tid/season match, even when no attrs requested", async () => {
	const t = await getFormatted({
		seasonAttrs: ["season", "won"],
		stats: ["gp", "pssCmp", "cmpPct"],
		tid: 4,
		season: g.get("season"),
	});
	assert.deepStrictEqual(t, {
		seasonAttrs: {
			season: g.get("season"),
			won: 0,
		},
		stats: {
			gp: 10,
			pssCmp: 50,
			cmpPct: 50,
			playoffs: false,
		},
	});
});

test("return requested info if tid/season match, even when no seasonAttrs requested", async () => {
	const t = await getFormatted({
		attrs: ["tid", "abbrev"],
		stats: ["gp", "pssCmp", "cmpPct"],
		tid: 4,
		season: g.get("season"),
	});
	assert.deepStrictEqual(t, {
		tid: 4,
		abbrev: "BAL",
		stats: {
			gp: 10,
			pssCmp: 50,
			cmpPct: 50,
			playoffs: false,
		},
	});
});

test("return requested info if tid/season match, even when no stats requested", async () => {
	const t = await getFormatted({
		attrs: ["tid", "abbrev"],
		seasonAttrs: ["season", "won"],
		tid: 4,
		season: g.get("season"),
	});
	assert.deepStrictEqual(t, {
		tid: 4,
		abbrev: "BAL",
		seasonAttrs: {
			season: g.get("season"),
			won: 0,
		},
	});
});

test("return season totals if statType is 'totals'", async () => {
	const t = await getFormatted({
		stats: ["gp", "pssCmp", "pss", "cmpPct"],
		tid: 4,
		season: g.get("season"),
		statType: "totals",
	});
	assert.deepStrictEqual(t, {
		stats: {
			gp: 10,
			pssCmp: 50,
			pss: 100,
			cmpPct: 50,
			playoffs: false,
		},
	});
});

test("return playoff stats if playoffs is true", async () => {
	const t = await getFormatted({
		stats: ["gp", "pssCmp", "pss", "cmpPct"],
		tid: 4,
		season: g.get("season"),
		playoffs: true,
		regularSeason: false,
	});
	assert.deepStrictEqual(t, {
		stats: {
			gp: 4,
			pssCmp: 12,
			pss: 120,
			cmpPct: 10,
			playoffs: true,
		},
	});
});

test("return stats in an array if no season is specified", async () => {
	idb.league = mockIDBLeague();
	const t = await getFormatted({
		stats: ["gp", "pssCmp", "pss", "cmpPct"],
		tid: 4,
		playoffs: true,
		regularSeason: false,
	});
	// @ts-expect-error
	idb.league = undefined;
	assert.deepStrictEqual(t, {
		stats: [
			{
				gp: 4,
				pssCmp: 12,
				pss: 120,
				cmpPct: 10,
				playoffs: true,
			},
		],
	});
});

test("return stats in an array if regular season and playoffs are specified", async () => {
	idb.league = mockIDBLeague();
	const t = await getFormatted({
		stats: ["gp", "pssCmp", "pss", "cmpPct"],
		tid: 4,
		playoffs: true,
	});
	// @ts-expect-error
	idb.league = undefined;
	assert.deepStrictEqual(t, {
		stats: [
			{
				gp: 10,
				pssCmp: 50,
				pss: 100,
				cmpPct: 50,
				playoffs: false,
			},
			{
				gp: 4,
				pssCmp: 12,
				pss: 120,
				cmpPct: 10,
				playoffs: true,
			},
		],
	});
});

describe("TypeScript", () => {
	test("Returns attrs, seasonAttrs, and stats for a single season", async () => {
		const teams = await getFormattedAll({
			attrs: ["tid", "abbrev"],
			seasonAttrs: ["season", "won", "payroll"],
			stats: ["gp", "pssCmp", "cmpPct"],
			season: g.get("season"),
		});

		const t = await getFormatted({
			tid: 0,
			attrs: ["tid", "abbrev"],
			seasonAttrs: ["season", "won", "payroll"],
			stats: ["gp", "pssCmp", "cmpPct"],
			season: g.get("season"),
		});

		typeAssert<IsExact<(typeof teams)[number], Exclude<typeof t, undefined>>>(
			true,
		);

		typeAssert<
			IsExact<
				(typeof teams)[number],
				{
					tid: number;
					abbrev: string;
					seasonAttrs: {
						season: number;
						won: number;
						payroll: number;
					};
					stats: {
						gp: number;
						pssCmp: number;
						cmpPct: number;
						playoffs: boolean;
					};
				}
			>
		>(true);
	});

	test("Returns just attrs", async () => {
		const teams = await getFormattedAll({
			attrs: ["tid", "abbrev"],
			season: g.get("season"),
		});

		const t = await getFormatted({
			tid: 0,
			attrs: ["tid", "abbrev"],
			season: g.get("season"),
		});

		typeAssert<IsExact<(typeof teams)[number], Exclude<typeof t, undefined>>>(
			true,
		);

		typeAssert<
			IsExact<
				(typeof teams)[number],
				{
					tid: number;
					abbrev: string;
				}
			>
		>(true);
	});

	test("Returns just attrs and seasonAttrs", async () => {
		const teams = await getFormattedAll({
			attrs: ["tid", "abbrev"],
			seasonAttrs: ["season", "won", "payroll"],
			season: g.get("season"),
		});

		const t = await getFormatted({
			tid: 0,
			attrs: ["tid", "abbrev"],
			seasonAttrs: ["season", "won", "payroll"],
			season: g.get("season"),
		});

		typeAssert<IsExact<(typeof teams)[number], Exclude<typeof t, undefined>>>(
			true,
		);

		typeAssert<
			IsExact<
				(typeof teams)[number],
				{
					tid: number;
					abbrev: string;
					seasonAttrs: {
						season: number;
						won: number;
						payroll: number;
					};
				}
			>
		>(true);
	});

	test("Returns just attrs and stats", async () => {
		const teams = await getFormattedAll({
			attrs: ["tid", "abbrev"],
			stats: ["gp", "pssCmp", "cmpPct"],
			season: g.get("season"),
		});

		const t = await getFormatted({
			tid: 0,
			attrs: ["tid", "abbrev"],
			stats: ["gp", "pssCmp", "cmpPct"],
			season: g.get("season"),
		});

		typeAssert<IsExact<(typeof teams)[number], Exclude<typeof t, undefined>>>(
			true,
		);

		typeAssert<
			IsExact<
				(typeof teams)[number],
				{
					tid: number;
					abbrev: string;
					stats: {
						gp: number;
						pssCmp: number;
						cmpPct: number;
						playoffs: boolean;
					};
				}
			>
		>(true);
	});

	test("Returns just seasonAttrs and stats", async () => {
		const teams = await getFormattedAll({
			seasonAttrs: ["season", "won", "payroll"],
			stats: ["gp", "pssCmp", "cmpPct"],
			season: g.get("season"),
		});

		const t = await getFormatted({
			tid: 0,
			seasonAttrs: ["season", "won", "payroll"],
			stats: ["gp", "pssCmp", "cmpPct"],
			season: g.get("season"),
		});

		typeAssert<IsExact<(typeof teams)[number], Exclude<typeof t, undefined>>>(
			true,
		);

		typeAssert<
			IsExact<
				(typeof teams)[number],
				{
					seasonAttrs: {
						season: number;
						won: number;
						payroll: number;
					};
					stats: {
						gp: number;
						pssCmp: number;
						cmpPct: number;
						playoffs: boolean;
					};
				}
			>
		>(true);
	});

	test("Returns array for seasonAttrs and stats when no season is supplied", async () => {
		idb.league = mockIDBLeague();

		const teams = await getFormattedAll({
			attrs: ["tid", "abbrev"],
			seasonAttrs: ["season", "won", "payroll"],
			stats: ["gp", "pssCmp", "cmpPct"],
		});

		const t = await getFormatted({
			tid: 0,
			attrs: ["tid", "abbrev"],
			seasonAttrs: ["season", "won", "payroll"],
			stats: ["gp", "pssCmp", "cmpPct"],
		});

		typeAssert<IsExact<(typeof teams)[number], Exclude<typeof t, undefined>>>(
			true,
		);

		typeAssert<
			IsExact<
				(typeof teams)[number],
				{
					tid: number;
					abbrev: string;
					seasonAttrs: {
						season: number;
						won: number;
						payroll: number;
					}[];
					stats: {
						gp: number;
						pssCmp: number;
						cmpPct: number;
						playoffs: boolean;
					}[];
				}
			>
		>(true);

		// @ts-expect-error
		idb.league = undefined;
	});
});
