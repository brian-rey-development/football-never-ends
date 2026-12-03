import { assert, beforeAll, describe, test } from "vitest";
import { assert as typeAssert, type IsExact } from "conditional-type-checks";
import { PHASE, PLAYER } from "../../../../common/constants.ts";
import { resetCache, resetG } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { last } from "@fne/kernel";
import type {
	PlayerSalaryRow,
	PlayerFiltered,
	PlayerSeasonType,
} from "../../../../common/types/playerFormat.ts";
import type { Player } from "../../../../common/types/player.ts";
import type { NonEmptyArray } from "@fne/kernel";
import addRatingsRow from "../addRatingsRow.ts";
import addStatsRow from "../addStatsRow.ts";
import develop from "../develop.ts";
import { format } from "./index.ts";
import { formatAll } from "./index.ts";
import generate from "../generate.ts";
import { estimateRatings } from "../../scouting/estimate/liveEstimator.ts";

let p: Player;
beforeAll(async () => {
	resetG();
	g.setWithoutSavingToDB("season", 2011);
	p = {
		pid: 0,
		...generate(PLAYER.UNDRAFTED, 19, 2011, false),
	};
	p.tid = 4;
	g.setWithoutSavingToDB("season", 2012);
	p.contractDemand!.exp = g.get("season") + 1;
	await resetCache({
		players: [p],
	});
	addStatsRow(p, g.get("season"), false);
	addStatsRow(p, g.get("season"), true);
	addStatsRow(p, g.get("season"), false);
	const stats = p.stats;
	stats[0]!.gp = 5;
	stats[0]!.pssCmp = 20;
	stats[1]!.gp = 3;
	stats[1]!.pssCmp = 30;
	stats[2]!.season = 2013;
	stats[2]!.tid = 0;
	stats[2]!.gp = 8;
	stats[2]!.pssCmp = 56;
	develop(p, 0);

	addRatingsRow(p);
	develop(p, 0);

	addRatingsRow(p);
	assert(p.ratings[2]);
	p.ratings[2].season = 2013;
	develop(p, 0);

	addRatingsRow(p);
	assert(p.ratings[3]);
	p.ratings[3].season = 2014;
	develop(p, 0);
});

test("return requested info if tid/season match", async () => {
	const pf = await format(p, {
		attrs: ["tid", "awards"],
		ratings: ["season", "ovr"],
		stats: ["season", "tid", "pssCmp", "cmpPct", "av"],
		tid: 4,
		season: 2012,
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	assert.strictEqual(pf.tid, 4);
	assert.strictEqual(pf.awards.length, 0);
	assert.strictEqual(pf.ratings.season, 2012);
	assert.strictEqual(typeof pf.ratings.ovr, "number");
	assert.strictEqual(Object.keys(pf.ratings).length, 2);
	assert.strictEqual(pf.stats.season, 2012);
	assert.strictEqual(pf.stats.tid, 4);
	assert.strictEqual(typeof pf.stats.pssCmp, "number");
	assert.strictEqual(typeof pf.stats.cmpPct, "number");
	assert.strictEqual(typeof pf.stats.av, "number");
	assert.strictEqual(Object.keys(pf.stats).length, 6);
	assert(!Object.hasOwn(pf, "careerStats"));
	assert(!Object.hasOwn(pf, "careerStatsPlayoffs"));
});

test("return requested info if tid/season match for an array of player objects", async () => {
	const pfs = await formatAll([p, p], {
		attrs: ["tid", "awards"],
		ratings: ["season", "ovr"],
		stats: ["season", "tid", "pssCmp", "cmpPct", "av"],
		tid: 4,
		season: 2012,
	});

	assert.strictEqual(pfs.length, 2);

	for (const pf of pfs) {
		assert.strictEqual(pf.tid, 4);
		assert.strictEqual(pf.awards.length, 0);
		assert.strictEqual(pf.ratings.season, 2012);
		assert.strictEqual(typeof pf.ratings.ovr, "number");
		assert.strictEqual(Object.keys(pf.ratings).length, 2);
		assert.strictEqual(pf.stats.season, 2012);
		assert.strictEqual(pf.stats.tid, 4);
		assert.strictEqual(typeof pf.stats.pssCmp, "number");
		assert.strictEqual(typeof pf.stats.cmpPct, "number");
		assert.strictEqual(typeof pf.stats.av, "number");
		assert.strictEqual(Object.keys(pf.stats).length, 6);
		assert(!Object.hasOwn(pf, "careerStats"));
		assert(!Object.hasOwn(pf, "careerStatsPlayoffs"));
	}
});

test("return requested info if tid/season match, even when no attrs requested", async () => {
	const pf = await format(p, {
		ratings: ["season", "ovr"],
		stats: ["season", "tid", "pssCmp", "cmpPct", "av"],
		tid: 4,
		season: 2012,
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	assert.strictEqual(pf.ratings.season, 2012);
	assert.strictEqual(typeof pf.ratings.ovr, "number");
	assert.strictEqual(Object.keys(pf.ratings).length, 2);
	assert.strictEqual(pf.stats.season, 2012);
	assert.strictEqual(pf.stats.tid, 4);
	assert.strictEqual(typeof pf.stats.pssCmp, "number");
	assert.strictEqual(typeof pf.stats.cmpPct, "number");
	assert.strictEqual(typeof pf.stats.av, "number");
	assert.strictEqual(Object.keys(pf.stats).length, 6);
	assert(!Object.hasOwn(pf, "careerStats"));
	assert(!Object.hasOwn(pf, "careerStatsPlayoffs"));
});

test("return requested info if tid/season match, even when no ratings requested", async () => {
	const pf = await format(p, {
		attrs: ["tid", "awards"],
		stats: ["season", "tid", "pssCmp", "cmpPct", "av"],
		tid: 4,
		season: 2012,
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	assert.strictEqual(pf.tid, 4);
	assert.strictEqual(pf.awards.length, 0);
	assert(!Object.hasOwn(pf, "ratings"));
	assert.strictEqual(pf.stats.season, 2012);
	assert.strictEqual(pf.stats.tid, 4);
	assert.strictEqual(typeof pf.stats.pssCmp, "number");
	assert.strictEqual(typeof pf.stats.cmpPct, "number");
	assert.strictEqual(typeof pf.stats.av, "number");
	assert.strictEqual(Object.keys(pf.stats).length, 6);
	assert(!Object.hasOwn(pf, "careerStats"));
	assert(!Object.hasOwn(pf, "careerStatsPlayoffs"));
});

test("return requested info if tid/season match, even when no stats requested", async () => {
	const pf = await format(p, {
		attrs: ["tid", "awards"],
		ratings: ["season", "ovr"],
		tid: 4,
		season: 2012,
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	assert.strictEqual(pf.tid, 4);
	assert.strictEqual(pf.awards.length, 0);
	assert.strictEqual(pf.ratings.season, 2012);
	assert.strictEqual(typeof pf.ratings.ovr, "number");
	assert.strictEqual(Object.keys(pf.ratings).length, 2);
	assert(!Object.hasOwn(pf, "stats"));
	assert(!Object.hasOwn(pf, "careerStats"));
	assert(!Object.hasOwn(pf, "careerStatsPlayoffs"));
});

test("return undefined if tid does not match any on record", async () => {
	const pf = await format(p, {
		attrs: ["tid", "awards"],
		ratings: ["season", "ovr"],
		stats: ["season", "tid", "pssCmp", "cmpPct", "av"],
		tid: 5,
		season: 2012,
	});
	assert.strictEqual(pf, undefined);
});

test("return undefined if season does not match any on record", async () => {
	const pf = await format(p, {
		attrs: ["tid", "awards"],
		ratings: ["season", "ovr"],
		stats: ["season", "abbrev", "pssCmp", "cmpPct", "av"],
		tid: 4,
		season: 2014,
	});
	assert.strictEqual(pf, undefined);
});

test("not return undefined with options.showNoStats even if tid does not match any on record", async () => {
	const pf = await format(p, {
		stats: ["gp", "pssCmp"],
		tid: 5,
		season: 2012,
		showNoStats: true,
	});
	assert.strictEqual(typeof pf, "object");
});

test("not return undefined with options.showNoStats if season does not match any on record", async () => {
	const pf = await format(p, {
		stats: ["gp", "pssCmp"],
		tid: 4,
		season: 2015,
		showNoStats: true,
	});
	assert.strictEqual(typeof pf, "object");
});

test("not return undefined with options.showRookies if the player was drafted this season", async () => {
	g.setWithoutSavingToDB("season", 2011);
	let pf = await format(p, {
		stats: ["gp", "pssCmp"],
		tid: 5,
		season: 2011,
		showRookies: true,
	});
	assert.strictEqual(typeof pf, "object");
	g.setWithoutSavingToDB("season", 2012);
	pf = await format(p, {
		stats: ["gp", "pssCmp"],
		tid: 5,
		season: 2011,
		showRookies: true,
	});
	assert.strictEqual(pf, undefined);
});

test("fuzz ratings if options.fuzz is true", async () => {
	let pf = await format(p, {
		ratings: ["ovr"],
		tid: 4,
		season: 2012,
		fuzz: false,
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	assert(p.ratings[1]);

	assert.strictEqual(pf.ratings.ovr, p.ratings[1].ovr);
	pf = await format(p, {
		ratings: ["ovr"],
		tid: 4,
		season: 2012,
		fuzz: true,
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	const estimate = estimateRatings(
		p,
		p.ratings[1],
		g.get("userTid"),
		DEFAULT_LEVEL,
		{ purpose: "display" },
	);
	assert.strictEqual(pf.ratings.ovr, estimate.ovr);
});

test("fuzz exposes ranges and per-rating sds, and without fuzz they collapse to the truth", async () => {
	const options = {
		ratings: ["ovr", "pot", "ovrRange", "potRange", "ratingSds", "hgt"],
		tid: 4,
		season: 2012,
	} as const;
	const fuzzed = await format(p, { ...options, fuzz: true });
	const exact = await format(p, { ...options, fuzz: false });
	assert(fuzzed);
	assert(exact);
	assert(p.ratings[1]);

	const [low, high] = fuzzed.ratings.ovrRange;
	assert.isAtMost(low, fuzzed.ratings.ovr);
	assert.isAtLeast(high, fuzzed.ratings.ovr);
	assert.isAbove(high - low, 0);
	assert.strictEqual(fuzzed.ratings.ratingSds.hgt, 0);
	assert.strictEqual(fuzzed.ratings.hgt, p.ratings[1].hgt);

	assert.deepStrictEqual(exact.ratings.ovrRange, [
		p.ratings[1].ovr,
		p.ratings[1].ovr,
	]);
	assert.strictEqual(exact.ratings.ovr, p.ratings[1].ovr);
	assert.isTrue(Object.values(exact.ratings.ratingSds).every((sd) => sd === 0));
});

test("return stats and ratings from all seasons and teams if no season or team is specified", async () => {
	const pf = await format(p, {
		attrs: ["tid", "awards"],
		ratings: ["season", "ovr"],
		stats: ["season", "tid", "pssCmp"],
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	assert(pf.ratings[0]);
	assert(pf.ratings[1]);
	assert(pf.ratings[2]);
	assert(pf.stats[0]);
	assert(pf.stats[1]);
	assert.strictEqual(pf.tid, 4);
	assert.strictEqual(pf.awards.length, 0);
	assert.strictEqual(pf.ratings[0].season, 2011);
	assert.strictEqual(typeof pf.ratings[0].ovr, "number");
	assert.strictEqual(pf.ratings[1].season, 2012);
	assert.strictEqual(typeof pf.ratings[1].ovr, "number");
	assert.strictEqual(pf.ratings[2].season, 2013);
	assert.strictEqual(typeof pf.ratings[2].ovr, "number");
	assert.strictEqual(pf.stats[0].season, 2012);
	assert.strictEqual(pf.stats[0].tid, 4);
	assert.strictEqual(pf.stats[0].pssCmp, 20);
	assert.strictEqual(pf.stats[1].season, 2013);
	assert.strictEqual(pf.stats[1].tid, 0);
	assert.strictEqual(pf.stats[1].pssCmp, 56);
	assert.strictEqual(pf.careerStats.pssCmp, 76);
	assert(!Object.hasOwn(pf, "careerStatsPlayoffs"));
});

test("return stats and ratings from all seasons with a specific team if no season is specified but a team is", async () => {
	const pf = await format(p, {
		attrs: ["tid", "awards"],
		ratings: ["season", "ovr"],
		stats: ["season", "tid", "pssCmp"],
		tid: 4,
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	assert(pf.ratings[0]);
	assert(pf.stats[0]);
	assert.strictEqual(pf.tid, 4);
	assert.strictEqual(pf.awards.length, 0);
	assert.strictEqual(pf.ratings[0].season, 2012);
	assert.strictEqual(typeof pf.ratings[0].ovr, "number");
	assert.strictEqual(pf.ratings.length, 1);
	assert.strictEqual(pf.stats[0].season, 2012);
	assert.strictEqual(pf.stats[0].tid, 4);
	assert.strictEqual(pf.stats[0].pssCmp, 20);
	assert.strictEqual(pf.stats.length, 1);
	assert.strictEqual(pf.careerStats.pssCmp, 20);
	assert(!Object.hasOwn(pf, "careerStatsPlayoffs"));
});

test("mergeStats totOnly when first row has >0 GP and second has 0 GP", async () => {
	const p2 = helpers.deepCopy(p);
	p2.stats[1]!.playoffs = false;
	p2.stats[1]!.tid = 20;
	p2.stats[1]!.gp = 0;
	p2.stats[1]!.pssCmp = 0;

	const pf = await format(p2, {
		stats: ["gp", "tid"],
		season: 2012,
		mergeStats: "totOnly",
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	// There was a bug where this returned 0, even though it should be 5 GP from the first season
	assert.strictEqual(pf.stats.gp, 5);
	assert.strictEqual(pf.stats.tid, 4);
});

test("careerStats works when player has no stats rows", async () => {
	const p = {
		pid: 0,
		...generate(PLAYER.UNDRAFTED, 19, 2011, false),
	};
	const pf = await format(p, {
		stats: ["gp", "playoffs", "av"],
	});

	assert.deepStrictEqual(pf, {
		stats: [],
		careerStats: { gp: 0, playoffs: false, av: 0 },
	});
});

test("careerStatsByTeam sums stats for each team, in order of each team's first season", async () => {
	const pf = await format(p, {
		stats: ["gp", "pssCmp"],
		seasonType: ["regularSeason", "playoffs", "combined"],
		careerStatsByTeam: true,
	});

	if (!pf) {
		throw new Error("Missing player");
	}

	assert.deepStrictEqual(
		pf.careerStatsByTeam.regularSeason.map(({ tid, numSeasons, stats }) => ({
			tid,
			numSeasons,
			gp: stats.gp,
			pssCmp: stats.pssCmp,
		})),
		[
			{ tid: 4, numSeasons: 1, gp: 5, pssCmp: 20 },
			{ tid: 0, numSeasons: 1, gp: 8, pssCmp: 56 },
		],
	);
	assert.deepStrictEqual(
		pf.careerStatsByTeam.playoffs.map(({ tid, stats }) => ({
			tid,
			gp: stats.gp,
			pssCmp: stats.pssCmp,
		})),
		[{ tid: 4, gp: 3, pssCmp: 30 }],
	);

	// Combined includes both regular season and playoffs
	assert.deepStrictEqual(
		pf.careerStatsByTeam.combined.map(({ tid, stats }) => ({
			tid,
			gp: stats.gp,
			pssCmp: stats.pssCmp,
		})),
		[
			{ tid: 4, gp: 8, pssCmp: 50 },
			{ tid: 0, gp: 8, pssCmp: 56 },
		],
	);
});

describe("TypeScript", () => {
	test("Returns attrs, ratings, and stats as objects for a single season", async () => {
		const players = await formatAll([p], {
			attrs: ["tid", "awards"],
			ratings: ["season", "ovr"],
			stats: ["season", "tid", "pssCmp", "cmpPct", "av"],
			tid: 4,
			season: 2012,
		});

		const pf = await format(p, {
			attrs: ["tid", "awards"],
			ratings: ["season", "ovr"],
			stats: ["season", "tid", "pssCmp", "cmpPct", "av"],
			tid: 4,
			season: 2012,
		});

		typeAssert<
			IsExact<(typeof players)[number], Exclude<typeof pf, undefined>>
		>(true);

		typeAssert<
			IsExact<
				(typeof players)[number],
				{
					tid: number;
					awards: Player["awards"];
					ratings: {
						season: number;
						ovr: number;
					};
					stats: {
						season: number;
						tid: number;
						pssCmp: number | undefined;
						cmpPct: number | undefined;
						av: number | undefined;
						playoffs: boolean;
						hasTot?: true;
					};
				}
			>
		>(true);
	});

	test("Returns just attrs", async () => {
		const pf = await format(p, {
			attrs: ["tid", "awards"],
			season: 2012,
		});

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>,
				{
					tid: number;
					awards: Player["awards"];
				}
			>
		>(true);
	});

	test("Returns arrays and careerStats when no season is supplied", async () => {
		const pf = await format(p, {
			attrs: ["tid"],
			ratings: ["season", "ovr"],
			stats: ["season", "pssCmp"],
		});

		type StatsRow = {
			season: number;
			pssCmp: number | undefined;
			playoffs: boolean;
			hasTot?: true;
		};

		type CareerStatsRow = {
			season: number;
			pssCmp: number | undefined;
			playoffs: false;
			hasTot?: true;
		};

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>,
				{
					tid: number;
					ratings: NonEmptyArray<{
						season: number;
						ovr: number;
					}>;
					stats: StatsRow[];
					careerStats: CareerStatsRow;
				}
			>
		>(true);
	});

	test("Returns stats array and no careerStats for a single season with both playoffs and regular season", async () => {
		const pf = await format(p, {
			stats: ["gp", "pssCmp"],
			tid: 4,
			season: 2012,
			seasonType: ["regularSeason", "playoffs"],
		});

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>,
				{
					stats: {
						gp: number | undefined;
						pssCmp: number | undefined;
						playoffs: boolean;
						hasTot?: true;
					}[];
				}
			>
		>(true);
	});

	test("Returns stats object for a single season with only playoffs", async () => {
		const pf = await format(p, {
			stats: ["gp"],
			season: 2012,
			seasonType: "playoffs",
		});

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>,
				{
					stats: {
						gp: number | undefined;
						playoffs: boolean;
						hasTot?: true;
					};
				}
			>
		>(true);
	});

	test("Returns careerStats and careerStatsPlayoffs when no season is supplied and seasonType includes regular season and playoffs", async () => {
		const pf = await format(p, {
			stats: ["gp"],
			seasonType: ["regularSeason", "playoffs"],
		});

		type StatsRow = {
			gp: number | undefined;
			playoffs: boolean;
			hasTot?: true;
		};

		type CareerStatsRow<PlayoffsValue> = {
			gp: number | undefined;
			playoffs: PlayoffsValue;
			hasTot?: true;
		};

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>,
				{
					stats: StatsRow[];
					careerStats: CareerStatsRow<false>;
					careerStatsPlayoffs: CareerStatsRow<true>;
				}
			>
		>(true);
	});

	test("Returns object or array, and optional careerStats, when season and seasonType are not known statically", async () => {
		// Functions rather than constants, otherwise TypeScript narrows the types
		const getSeason = (): number | undefined => 2012;
		const getSeasonType = (): PlayerSeasonType => "regularSeason";
		const pf = await format(p, {
			ratings: ["ovr"],
			stats: ["gp"],
			season: getSeason(),
			seasonType: getSeasonType(),
		});

		type StatsRow = {
			gp: number | undefined;
			playoffs: boolean | "combined";
			hasTot?: true;
		};

		type CareerStatsRow<PlayoffsValue> = {
			gp: number | undefined;
			playoffs: PlayoffsValue;
			hasTot?: true;
		};

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>["ratings"],
				{ ovr: number } | NonEmptyArray<{ ovr: number }>
			>
		>(true);
		typeAssert<
			IsExact<Exclude<typeof pf, undefined>["stats"], StatsRow | StatsRow[]>
		>(true);
		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>["careerStats"],
				CareerStatsRow<false> | undefined
			>
		>(true);
		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>["careerStatsPlayoffs"],
				CareerStatsRow<true> | undefined
			>
		>(true);
		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>["careerStatsCombined"],
				CareerStatsRow<"combined"> | undefined
			>
		>(true);
	});

	test("Returns stats object for a single season when seasonType is a single value not known statically", async () => {
		const getSeasonType = (): PlayerSeasonType => "regularSeason";
		const pf = await format(p, {
			stats: ["gp"],
			season: 2012,
			seasonType: getSeasonType(),
		});

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>["stats"],
				{
					gp: number | undefined;
					playoffs: boolean | "combined";
					hasTot?: true;
				}
			>
		>(true);
	});

	test("Returns stats array for a single season when seasonType is an array, even with one value", async () => {
		const pf = await format(p, {
			stats: ["gp"],
			tid: 4,
			season: 2012,
			seasonType: ["regularSeason"],
		});

		assert(Array.isArray(pf?.stats));

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>["stats"],
				{
					gp: number | undefined;
					playoffs: boolean;
					hasTot?: true;
				}[]
			>
		>(true);
	});

	test("Derived and overridden attrs have the correct types", async () => {
		const pf = await format(p, {
			attrs: [
				"name",
				"age",
				"hof",
				"diedYear",
				"note",
				"untradable",
				"salaries",
			],
			season: 2012,
		});

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>,
				{
					name: string;
					age: number;
					hof: boolean;
					diedYear: number | null;
					note: string | undefined;
					untradable: boolean;
					untradableMsg?: string;
					salaries: PlayerSalaryRow[];
				}
			>
		>(true);
	});

	test("Invalid attrs, ratings, and stats are errors", () => {
		// Not called, just type checked
		const f = async () => {
			await format(p, {
				// @ts-expect-error
				attrs: ["notAnAttr"],
			});
			await format(p, {
				// @ts-expect-error
				ratings: ["notARating"],
			});
			await format(p, {
				// @ts-expect-error
				stats: ["notAStat"],
			});
		};
		assert.strictEqual(typeof f, "function");
	});

	test("contract.exp may be undefined with seasonRange and no season", async () => {
		const pf = await format(p, {
			attrs: ["contract"],
			seasonRange: [2011, 2012],
		});
		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>["contract"]["exp"],
				number | undefined
			>
		>(true);

		const pf2 = await format(p, {
			attrs: ["contract"],
			season: 2012,
			seasonRange: [2011, 2012],
		});
		typeAssert<
			IsExact<Exclude<typeof pf2, undefined>["contract"]["exp"], number>
		>(true);
	});

	test("Single season stats may be undefined with showRookies unless showNoStats is also set", async () => {
		type StatsRow = {
			gp: number | undefined;
			playoffs: boolean;
			hasTot?: true;
		};

		const pf = await format(p, {
			stats: ["gp"],
			season: 2012,
			showRookies: true,
		});
		typeAssert<
			IsExact<Exclude<typeof pf, undefined>["stats"], StatsRow | undefined>
		>(true);

		// showNoStats adds an empty row, which has no playoffs value
		const pf2 = await format(p, {
			stats: ["gp"],
			season: 2012,
			showRookies: true,
			showNoStats: true,
		});
		typeAssert<
			IsExact<
				Exclude<typeof pf2, undefined>["stats"],
				{
					gp: number | undefined;
					playoffs: boolean | undefined;
					hasTot?: true;
				}
			>
		>(true);
	});

	test("combined stats", async () => {
		const pf = await format(p, {
			stats: ["gp"],
			seasonType: ["regularSeason", "combined"],
		});

		// playoffs in career stats matches the rows being summed, rather than being a sum itself
		assert.strictEqual(pf?.careerStats.playoffs, false);
		assert.strictEqual(pf?.careerStatsCombined.playoffs, "combined");

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>,
				{
					stats: {
						gp: number | undefined;
						playoffs: boolean | "combined";
						hasTot?: true;
					}[];
					careerStats: {
						gp: number | undefined;
						playoffs: false;
						hasTot?: true;
					};
					careerStatsCombined: {
						gp: number | undefined;
						playoffs: "combined";
						hasTot?: true;
					};
				}
			>
		>(true);
	});

	test("PlayerFiltered matches player.formatAll output", async () => {
		const pf = await format(p, {
			attrs: ["pid", "name"],
			ratings: ["ovr"],
			stats: ["gp"],
			season: 2012,
		});

		typeAssert<
			IsExact<
				Exclude<typeof pf, undefined>,
				PlayerFiltered<{
					attrs: ["pid", "name"];
					ratings: ["ovr"];
					stats: ["gp"];
					season: number;
				}>
			>
		>(true);
	});

	test("Ratings array is never empty, so the last row is always defined", async () => {
		const pf = await format(p, {
			ratings: ["season", "ovr"],
		});

		if (!pf) {
			throw new Error("Missing player");
		}

		const lastRatings = last(pf.ratings);
		typeAssert<IsExact<typeof lastRatings, { season: number; ovr: number }>>(
			true,
		);
	});

	test("Empty ratings array is the same as not requesting ratings", async () => {
		const pf = await format(p, {
			attrs: ["pid"],
			ratings: [],
			season: 2012,
		});

		assert(pf);
		assert(!Object.hasOwn(pf, "ratings"));

		typeAssert<IsExact<Exclude<typeof pf, undefined>, { pid: number }>>(true);
	});
});

test("salaries only include what was paid of a contract that ended early during the season with no team owing the rest", async () => {
	const season = g.get("season");
	const prevPhase = g.get("phase");
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);

	const p2: Player = {
		...p,
		pid: 1,
		tid: 4,
		contractDemand: undefined,
		contracts: [
			// Replaced by a new contract during the season
			{
				type: "unknown",
				start: season,
				amounts: [1000],
				payments: [{ season, tid: 4, amount: 100 }],
				endedEarly: { season, phase: PHASE.REGULAR_SEASON },
			},
			{
				type: "unknown",
				start: season,
				amounts: [2000, 2000],
				payments: [],
			},
		],
	};

	const pf = await format(p2, {
		attrs: ["salaries", "salariesTotal"],
	});
	g.setWithoutSavingToDB("phase", prevPhase);

	assert.deepStrictEqual(
		pf!.salaries.map((row) => [row.season, row.amount]),
		[
			[season, 0.1],
			[season, 2],
			[season + 1, 2],
		],
	);
	assert.strictEqual(pf!.salariesTotal, 4.1);
});
