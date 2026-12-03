import { assert, beforeAll, beforeEach, describe, test } from "vitest";
import { PHASE, PLAYER } from "../../../../common/constants.ts";
import { DEFAULT_LEVEL, MAX_LEVEL } from "@fne/football";
import {
	ENTRY_BYTES_WITH_OVRS,
	ENTRY_BYTES_WITHOUT_OVRS,
	MAX_BYTES_PER_GENERATION,
	memoizeEstimate,
	type EstimateContext,
	computeEstimate,
	type EstimateOptions,
	type RatingsEstimate,
	type ScoutingPlayer,
} from "@fne/football/scouting";
import { getSdContext, memoizedEstimate } from "./liveEstimator.ts";
import type { PlayerRatings } from "@fne/football";
import { last } from "@fne/kernel";
import {
	makeAiReports,
	makeScoutingReport,
	resetG,
	startAutoPlay,
} from "../../../../test/helpers.ts";
import { getReportPrecision } from "../../../../common/scoutingReports.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import develop from "../../player/develop.ts";
import generate from "../../player/generate.ts";
const SEASON = 2016;
const ENTRIES_PER_GENERATION = Math.ceil(
	MAX_BYTES_PER_GENERATION / ENTRY_BYTES_WITH_OVRS,
);
const LID = 1;
const PERSPECTIVE_TID = 3;
const OTHER_TID = 7;
const PID = 10;
const RATING_CHANGE = 7;
const REPORT_PRECISION = 0.03;
const FULL: EstimateOptions = { ovrs: true, intervals: true };
const REUSE_PASSES = 4;

type Player = ReturnType<typeof generate> & { pid: number };

const makePlayer = (): Player => {
	const p = generate(PLAYER.UNDRAFTED, 21, SEASON, false);
	develop(p, 0);
	return { ...p, pid: PID, tid: OTHER_TID };
};

const rowOf = (p: Player) => last(p.ratings) as PlayerRatings;

// A stand-in for computeEstimate that counts how often it really runs
const makeCountingCache = () => {
	const calls = { count: 0 };
	let knowledge = "a";
	let generation = "g1";
	const memo = memoizeEstimate(
		(_p, row): RatingsEstimate => {
			calls.count += 1;
			return {
				ratings: {},
				sds: {},
				ovr: row.ovr,
				pot: row.pot,
				potVisible: true,
			};
		},
		(p, perspectiveTid): EstimateContext<string> => ({
			generation,
			playerKey: p.pid ?? "",
			knowledge,
			knowledgeKey: `${knowledge}:${perspectiveTid}`,
		}),
	);
	return {
		calls,
		memo,
		setKnowledge: (value: string) => {
			knowledge = value;
		},
		setGeneration: (value: string) => {
			generation = value;
		},
	};
};

const fakePlayer: ScoutingPlayer = {
	pid: 1,
	tid: 0,
	firstName: "A",
	lastName: "B",
	born: { year: 2000 },
	draft: { year: 2020 },
	stats: [],
};

const fakeRow = (ovr: number) =>
	({ pos: "QB", ovr, pot: ovr, season: SEASON }) as PlayerRatings;

describe("memoizeEstimate", () => {
	test("computes once for repeated identical inputs", () => {
		const { calls, memo } = makeCountingCache();
		const row = fakeRow(50);
		const first = memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		const second = memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		assert.strictEqual(calls.count, 1);
		assert.strictEqual(first, second);
	});

	test("recomputes after the row is changed in place", () => {
		const { calls, memo } = makeCountingCache();
		const row = fakeRow(50);
		memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		(row as { ovr: number }).ovr = 60;
		const estimate = memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		assert.strictEqual(calls.count, 2);
		assert.strictEqual(estimate.ovr, 60);
	});

	test("recomputes when knowledge, perspective or options change", () => {
		const { calls, memo, setKnowledge } = makeCountingCache();
		const row = fakeRow(50);
		memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		memo(fakePlayer, row, OTHER_TID, DEFAULT_LEVEL);
		memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL, { ovrs: false });
		memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL, { pots: false });
		setKnowledge("b");
		memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		assert.strictEqual(calls.count, 5);
	});

	test("a new generation empties the cache", () => {
		const { calls, memo, setGeneration } = makeCountingCache();
		const row = fakeRow(50);
		memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		setGeneration("g2");
		memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		assert.strictEqual(calls.count, 2);
		assert.strictEqual(memo.size(), 1);
	});

	test("a copy of a row gets the same estimate as the row", () => {
		const { memo } = makeCountingCache();
		const row = fakeRow(50);
		const original = memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		const copy = memo(fakePlayer, { ...row }, PERSPECTIVE_TID, DEFAULT_LEVEL);
		assert.deepEqual(copy, original);
	});

	test("stays bounded and keeps recent entries when full", () => {
		const { calls, memo } = makeCountingCache();
		const total = 2 * ENTRIES_PER_GENERATION + 1;
		const rows = Array.from({ length: total }, (_, ovr) => fakeRow(ovr));
		for (const row of rows) {
			memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		}
		assert.isAtMost(memo.size(), 2 * ENTRIES_PER_GENERATION);
		const before = calls.count;
		memo(fakePlayer, rows.at(-1)!, PERSPECTIVE_TID, DEFAULT_LEVEL);
		assert.strictEqual(calls.count, before);
	});

	test("what is kept is bounded in bytes, so entries without ovrs are more of them", () => {
		const { memo } = makeCountingCache();
		const total = 4 * ENTRIES_PER_GENERATION;
		for (let i = 0; i < total; i++) {
			memo(fakePlayer, fakeRow(i), PERSPECTIVE_TID, DEFAULT_LEVEL, {
				ovrs: false,
			});
		}
		const bound = 2 * (MAX_BYTES_PER_GENERATION + ENTRY_BYTES_WITHOUT_OVRS);
		assert.isAtMost(memo.size() * ENTRY_BYTES_WITHOUT_OVRS, bound);
		assert.isAbove(memo.size(), 2 * ENTRIES_PER_GENERATION);
	});

	test("what is shared between estimates is dropped with them", () => {
		const { memo, setKnowledge } = makeCountingCache();
		const total = 2 * ENTRIES_PER_GENERATION + 1;
		for (let i = 0; i < total; i++) {
			setKnowledge(`k${i}`);
			memo(fakePlayer, fakeRow(i % 100), PERSPECTIVE_TID, DEFAULT_LEVEL);
		}
		assert.isAtMost(memo.sharedSdsSize(), ENTRIES_PER_GENERATION);
	});

	test("stays bounded when the same working set larger than one generation is reused", () => {
		const { memo } = makeCountingCache();
		const rows = Array.from(
			{ length: (3 * ENTRIES_PER_GENERATION) / 2 },
			(_, ovr) => fakeRow(ovr),
		);
		for (let pass = 0; pass < REUSE_PASSES; pass++) {
			for (const row of rows) {
				memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
			}
		}
		assert.isAtMost(memo.size(), 2 * ENTRIES_PER_GENERATION);
	});

	test("a row with a NaN rating is still cached", () => {
		const { calls, memo } = makeCountingCache();
		const row = { ...fakeRow(50), spd: Number.NaN } as PlayerRatings;
		memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		memo(fakePlayer, row, PERSPECTIVE_TID, DEFAULT_LEVEL);
		assert.strictEqual(calls.count, 1);
	});

	test("does not share sds between estimates that computed different sds", () => {
		const memo = memoizeEstimate(
			(_p, row): RatingsEstimate => ({
				ratings: {},
				sds: { spd: row.ovr },
				ovr: row.ovr,
				pot: row.pot,
				potVisible: true,
			}),
			(p): EstimateContext<string> => ({
				generation: "g1",
				playerKey: p.pid ?? "",
				knowledge: "a",
				knowledgeKey: "a",
			}),
		);
		const low = memo(fakePlayer, fakeRow(40), PERSPECTIVE_TID, DEFAULT_LEVEL);
		const high = memo(fakePlayer, fakeRow(60), PERSPECTIVE_TID, DEFAULT_LEVEL);
		assert.deepEqual(low.sds, { spd: 40 });
		assert.deepEqual(high.sds, { spd: 60 });
	});

	test("cached estimates can't be changed by callers", () => {
		const { memo } = makeCountingCache();
		const estimate = memo(fakePlayer, fakeRow(50), PERSPECTIVE_TID, 1);
		assert.throws(() => {
			(estimate as { ovr: number }).ovr = 99;
		}, TypeError);
		assert.throws(() => {
			estimate.ratings.spd = 99;
		}, TypeError);
	});
});

type Perturbation = {
	name: string;

	// Puts the player in the state the change starts from, before the first estimate
	setup?: (p: Player) => void;
	apply: (p: Player) => void;
	options?: EstimateOptions;
};

const makeUserTeam = () => {
	g.setWithoutSavingToDB("userTid", PERSPECTIVE_TID);
	g.setWithoutSavingToDB("userTids", [PERSPECTIVE_TID]);
};

const makeLastSeasonRow = (p: Player) => {
	g.setWithoutSavingToDB("season", SEASON + 1);
	makeUserTeam();
	p.stats = [];
};

// Every input computeEstimate reads, directly or through g. Adding an input to the estimate without adding it to the cache key makes one of these fail.
const perturbations: Perturbation[] = [
	{
		name: "rating changed in place",
		apply: (p) => {
			const row = rowOf(p) as unknown as Record<string, number>;
			row.thv = Math.min(100, row.thv! + RATING_CHANGE);
		},
	},
	{
		name: "ovr and pot changed in place",
		apply: (p) => {
			const row = rowOf(p) as { ovr: number; pot: number };
			row.ovr += RATING_CHANGE;
			row.pot += RATING_CHANGE;
		},
	},
	{
		name: "row marked as an injury row",
		apply: (p) => {
			rowOf(p).injuryIndex = 0;
		},
	},
	{
		name: "position changed",
		apply: (p) => {
			const row = rowOf(p) as { pos: string };
			row.pos = row.pos === "QB" ? "RB" : "QB";
		},
	},
	{
		name: "position pot changed",
		apply: (p) => {
			const pots = rowOf(p).pots!;
			pots.QB = pots.QB! + RATING_CHANGE;
		},
	},
	{
		name: "joined the perspective team",
		apply: (p) => {
			p.tid = PERSPECTIVE_TID;
		},
	},
	{
		name: "drafted in an earlier year",
		apply: (p) => {
			p.draft.year -= 2;
		},
	},
	{
		name: "born in another year, with the potential unseen",
		setup: (p) => {
			makeUserTeam();
			p.tid = PLAYER.FREE_AGENT;
		},
		apply: (p) => {
			p.born.year -= 3;
		},
	},
	{
		name: "traded away this season, with a stats row for the team",
		setup: (p) => {
			p.tid = PERSPECTIVE_TID;
		},
		apply: (p) => {
			p.tid = PERSPECTIVE_TID + 1;
			p.stats = [{ season: SEASON, tid: PERSPECTIVE_TID }] as Player["stats"];
		},
	},
	{
		name: "next season",
		apply: () => {
			g.setWithoutSavingToDB("season", SEASON + 1);
		},
	},
	{
		name: "other scouting seed",
		apply: () => {
			g.setWithoutSavingToDB("scoutingSeed", 4242);
		},
	},
	{
		name: "other league",
		apply: () => {
			g.setWithoutSavingToDB("lid", LID + 1);
		},
	},
	{
		name: "user team gets a scouting report",
		setup: makeUserTeam,
		apply: (p) => {
			p.scoutingReports = [
				makeScoutingReport(PERSPECTIVE_TID, getReportPrecision(DEFAULT_LEVEL)),
			];
		},
	},
	{
		name: "user team scouts another report",
		setup: (p) => {
			makeUserTeam();
			p.scoutingReports = [
				makeScoutingReport(PERSPECTIVE_TID, REPORT_PRECISION),
			];
		},
		apply: (p) => {
			p.scoutingReports!.push(
				makeScoutingReport(PERSPECTIVE_TID, REPORT_PRECISION),
			);
		},
	},
	{
		name: "the team starts controlling the user's team",
		apply: makeUserTeam,
	},
	{
		name: "auto play starts, for an AI decision about the user's team",
		options: { purpose: "ai" },
		setup: (p) => {
			makeUserTeam();
			p.tid = PLAYER.FREE_AGENT;
		},
		apply: () => {
			startAutoPlay(SEASON + 1, PHASE.PLAYOFFS);
		},
	},
	{
		name: "spectator mode starts, for an AI decision about the user's team",
		options: { purpose: "ai" },
		setup: (p) => {
			makeUserTeam();
			p.tid = PLAYER.FREE_AGENT;
		},
		apply: () => {
			g.setWithoutSavingToDB("spectator", true);
		},
	},
	{
		name: "an AI team's scouts report on a free agent",
		setup: (p) => {
			p.tid = PLAYER.FREE_AGENT;
		},
		apply: (p) => {
			p.aiScoutingReports = makeAiReports(PERSPECTIVE_TID, REPORT_PRECISION);
		},
	},
	{
		name: "an AI team's scouts report on him a second time",
		setup: (p) => {
			p.tid = PLAYER.FREE_AGENT;
			p.aiScoutingReports = makeAiReports(PERSPECTIVE_TID, REPORT_PRECISION);
		},
		apply: (p) => {
			p.aiScoutingReports = makeAiReports(PERSPECTIVE_TID, REPORT_PRECISION, {
				count: 2,
			});
		},
	},
	{
		name: "past row, player had played for the team that season",
		setup: makeLastSeasonRow,
		apply: (p) => {
			p.stats = [{ season: SEASON, tid: PERSPECTIVE_TID }] as Player["stats"];
		},
	},
	{
		name: "past row, report delivered after that season",
		setup: (p) => {
			makeLastSeasonRow(p);
			p.scoutingReports = [
				{
					...makeScoutingReport(PERSPECTIVE_TID, REPORT_PRECISION),
					deliveredSeason: SEASON + 1,
				},
			];
		},
		apply: (p) => {
			p.scoutingReports![0]!.deliveredSeason = SEASON;
		},
	},
	{
		name: "an injury is announced",
		apply: (p) => {
			p.injuries.push({ season: SEASON, games: 12, type: "Torn ACL" });
		},
	},
	{
		name: "an announced injury turns out to keep the player out for longer",
		setup: (p) => {
			p.injuries.push({ season: SEASON, games: 1, type: "Sprain" });
		},
		apply: (p) => {
			p.injuries[0]!.games = 12;
		},
	},
	{
		name: "a report delivered a season earlier",
		setup: (p) => {
			makeUserTeam();
			p.scoutingReports = [
				makeScoutingReport(PERSPECTIVE_TID, REPORT_PRECISION),
			];
		},
		apply: (p) => {
			p.scoutingReports![0]!.deliveredSeason = SEASON - 1;
		},
	},
	{
		name: "starts recorded in a finished season",
		setup: (p) => {
			makeLastSeasonRow(p);
			p.stats = [{ season: SEASON, tid: OTHER_TID, gs: 0 }] as Player["stats"];
		},
		apply: (p) => {
			p.stats[0]!.gs = 16;
		},
	},
	{
		name: "the season ends, so the starts of this season count",
		setup: (p) => {
			g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
			p.stats = [{ season: SEASON, tid: OTHER_TID, gs: 0 }] as Player["stats"];
		},
		apply: (p) => {
			p.stats[0]!.gs = 16;
			g.setWithoutSavingToDB("phase", PHASE.DRAFT);
		},
	},
	{
		name: "next phase",
		apply: () => {
			g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
		},
	},
];

describe("memoizedEstimate matches the uncached estimate", () => {
	let basePlayer: Player;

	beforeAll(() => {
		resetG();
		g.setWithoutSavingToDB("season", SEASON);
		g.setWithoutSavingToDB("lid", LID);
		basePlayer = makePlayer();
	});

	beforeEach(() => {
		g.setWithoutSavingToDB("season", SEASON);
		g.setWithoutSavingToDB("lid", LID);
		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		g.setWithoutSavingToDB("scoutingSeed", 1);
		g.setWithoutSavingToDB("userTid", 0);
		g.setWithoutSavingToDB("userTids", [0]);
		g.setWithoutSavingToDB("spectator", false);
		local.autoPlayUntil = undefined;
	});

	const check = (
		p: Player,
		tid: number,
		level: number,
		options: EstimateOptions,
	) => {
		const cached = memoizedEstimate(p, rowOf(p), tid, level, options);
		const fresh = computeEstimate(
			memoizedEstimate.caches,
			p,
			rowOf(p),
			tid,
			options,
			getSdContext(p, tid, level, options.purpose ?? "display"),
		);
		assert.deepEqual(cached, fresh);
	};

	for (const { name, setup, apply, options } of perturbations) {
		test(name, () => {
			const p = structuredClone(basePlayer);
			const full = { ...FULL, ...options };
			setup?.(p);
			check(p, PERSPECTIVE_TID, DEFAULT_LEVEL, full);
			apply(p);
			check(p, PERSPECTIVE_TID, DEFAULT_LEVEL, full);
		});
	}

	test("an estimate made in one phase is found in the next while the team knows what it knew", () => {
		const p = structuredClone(basePlayer);
		const phases = [PHASE.REGULAR_SEASON, PHASE.PLAYOFFS, PHASE.DRAFT];
		g.setWithoutSavingToDB("phase", phases[0]!);
		const first = memoizedEstimate(
			p,
			rowOf(p),
			PERSPECTIVE_TID,
			DEFAULT_LEVEL,
			FULL,
		);
		const size = memoizedEstimate.size();
		for (const phase of phases) {
			g.setWithoutSavingToDB("phase", phase);
			assert.strictEqual(
				memoizedEstimate(p, rowOf(p), PERSPECTIVE_TID, DEFAULT_LEVEL, FULL),
				first,
			);
			check(p, PERSPECTIVE_TID, DEFAULT_LEVEL, FULL);
		}
		assert.strictEqual(memoizedEstimate.size(), size);
	});

	test("a phase that makes a season count as played is not served what the one before it made", () => {
		const p = structuredClone(basePlayer);
		p.stats = [{ season: SEASON, tid: OTHER_TID, gs: 16 }] as Player["stats"];
		for (const phase of [PHASE.PLAYOFFS, PHASE.DRAFT, PHASE.PLAYOFFS]) {
			g.setWithoutSavingToDB("phase", phase);
			check(p, PERSPECTIVE_TID, DEFAULT_LEVEL, FULL);
		}
	});

	test("other perspective team, scouting level and options", () => {
		const p = structuredClone(basePlayer);
		check(p, PERSPECTIVE_TID, DEFAULT_LEVEL, FULL);
		check(p, OTHER_TID, DEFAULT_LEVEL, FULL);
		check(p, PERSPECTIVE_TID, MAX_LEVEL, FULL);
		check(p, PERSPECTIVE_TID, DEFAULT_LEVEL, { ovrs: false });
		check(p, PERSPECTIVE_TID, DEFAULT_LEVEL, { intervals: false });
		check(p, PERSPECTIVE_TID, DEFAULT_LEVEL, { pots: false });
	});
});
