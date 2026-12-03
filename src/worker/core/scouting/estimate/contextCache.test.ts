import { makeSeededRandom } from "@fne/kernel";
import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import {
	PUBLIC_TID,
	type ScoutingPlayer,
	createContextCache,
	MAX_SLOTS,
} from "@fne/football/scouting";
import { getSdContext, liveWorld } from "./liveEstimator.ts";
import { PHASE, PLAYER } from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import {
	makeAiReports,
	makeScoutingReport,
	resetG,
	saveWorkerState,
	startAutoPlay,
} from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import develop from "../../player/develop.ts";
import generate from "../../player/generate.ts";
import type { Purpose } from "@fne/football/scouting";

const SEASON = 2016;
const USER_TID = 3;
const AI_TID = 7;
const OTHER_AI_TID = 9;
const PID = 21;
const REPORT_PRECISION = 0.03;
const WALK_STEPS = 600;
const WALK_SEED = 20_261_204;
const GAMES_STARTED = 11;
const INJURY_GAMES = 12;

let basePlayer: Player;
let restoreState: () => void;

const makeStats = (p: Player) => {
	p.stats = [
		{ season: SEASON - 2, tid: OTHER_AI_TID, playoffs: false, gs: 8, gp: 16 },
		{ season: SEASON - 1, tid: AI_TID, playoffs: false, gs: 12, gp: 16 },
		{ season: SEASON - 1, tid: AI_TID, playoffs: true, gs: 1, gp: 1 },
		{ season: SEASON, tid: AI_TID, playoffs: false, gs: 4, gp: 5 },
	] as Player["stats"];
};

beforeAll(() => {
	restoreState = saveWorkerState();
	resetG();
	g.setWithoutSavingToDB("lid", 1);
	const p = generate(PLAYER.FREE_AGENT, 26, SEASON - 4, false);
	develop(p, 0);
	basePlayer = { ...p, pid: PID, tid: AI_TID };
	makeStats(basePlayer);
});

afterAll(() => {
	restoreState();
});

beforeEach(() => {
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("lid", 1);
	g.setWithoutSavingToDB("startingSeason", SEASON - 5);
	g.setWithoutSavingToDB("scoutingSeed", 1);
	g.setWithoutSavingToDB("userTid", USER_TID);
	g.setWithoutSavingToDB("userTids", [USER_TID]);
	g.setWithoutSavingToDB("spectator", false);
	local.autoPlayUntil = undefined;
});

const makeCache = (maxSlots?: number) => {
	const builds = { count: 0 };
	const cached = createContextCache(
		liveWorld,
		(p: ScoutingPlayer, tid: number, level: number, purpose: Purpose) => {
			builds.count += 1;
			return getSdContext(p, tid, level, purpose);
		},
		maxSlots,
	);
	return { builds, cached };
};

type Mutation = {
	name: string;
	// The state the change starts from, before the first context
	setup?: (p: Player) => void;
	apply: (p: Player) => void;
};

// A row of stats, or one that is not in the player when the walk has taken them all
const rowAt = (p: Player, index: number) =>
	p.stats.at(index) ?? ({} as Player["stats"][number]);

const lastRow = (p: Player) => rowAt(p, -1);

const mutations: Mutation[] = [
	{
		name: "a start is recorded",
		apply: (p) => (lastRow(p).gs = GAMES_STARTED),
	},
	{
		name: "a start is recorded in a past season",
		apply: (p) => {
			rowAt(p, 1).gs = GAMES_STARTED;
		},
	},
	{
		name: "minutes and games change",
		apply: (p) => {
			lastRow(p).gp = 9;
			lastRow(p).min = 400;
		},
	},
	{
		name: "a row is added",
		apply: (p) => {
			p.stats.push({
				season: SEASON,
				tid: OTHER_AI_TID,
				playoffs: false,
				gs: 2,
				gp: 2,
			} as Player["stats"][number]);
		},
	},
	{ name: "a row is removed", apply: (p) => void p.stats.pop() },
	{
		name: "a row changes team",
		apply: (p) => {
			rowAt(p, 1).tid = USER_TID;
		},
	},
	{
		name: "a row becomes a playoff row",
		apply: (p) => {
			rowAt(p, 0).playoffs = true;
		},
	},
	{
		name: "a row changes season",
		apply: (p) => {
			rowAt(p, 0).season = SEASON - 3;
		},
	},
	{ name: "all stats are gone", apply: (p) => (p.stats = []) },
	{
		name: "an injury is announced",
		apply: (p) => {
			p.injuries.push({ season: SEASON, games: INJURY_GAMES, type: "ACL" });
		},
	},
	{
		name: "an injury lasts longer",
		setup: (p) => {
			p.injuries.push({ season: SEASON, games: 1, type: "Sprain" });
		},
		apply: (p) => {
			if (p.injuries[0]) {
				p.injuries[0].games = INJURY_GAMES;
			}
		},
	},
	{
		name: "an injury was in another season",
		setup: (p) => {
			p.injuries.push({ season: SEASON, games: INJURY_GAMES, type: "ACL" });
		},
		apply: (p) => {
			if (p.injuries[0]) {
				p.injuries[0].season = SEASON - 1;
			}
		},
	},
	{ name: "he is traded", apply: (p) => (p.tid = USER_TID) },
	{ name: "he is released", apply: (p) => (p.tid = PLAYER.FREE_AGENT) },
	{ name: "he is renamed", apply: (p) => (p.firstName = "Other") },
	{ name: "his last name changes", apply: (p) => (p.lastName = "Another") },
	{ name: "he gets older", apply: (p) => (p.born.year -= 2) },
	{ name: "he was drafted earlier", apply: (p) => (p.draft.year -= 1) },
	{ name: "he loses his pid", apply: (p) => Reflect.deleteProperty(p, "pid") },
	{ name: "he gets another pid", apply: (p) => (p.pid = PID + 1) },
	{
		name: "the user asks for a report",
		apply: (p) => {
			p.scoutingReports = [
				...(p.scoutingReports ?? []),
				makeScoutingReport(USER_TID, REPORT_PRECISION),
			];
		},
	},
	{
		name: "a report of the user is sharper",
		apply: (p) => {
			p.scoutingReports = [makeScoutingReport(USER_TID, REPORT_PRECISION)];
			p.scoutingReports[0]!.precision *= 2;
		},
	},
	{
		name: "a report is delivered earlier",
		apply: (p) => {
			p.scoutingReports = [makeScoutingReport(USER_TID, REPORT_PRECISION)];
			p.scoutingReports[0]!.deliveredSeason = SEASON - 1;
		},
	},
	{
		name: "a report of another team is added",
		apply: (p) => {
			p.scoutingReports = [makeScoutingReport(AI_TID, REPORT_PRECISION)];
		},
	},
	{
		name: "a report changes team",
		apply: (p) => {
			p.scoutingReports = [makeScoutingReport(AI_TID, REPORT_PRECISION)];
			p.scoutingReports[0]!.tid = USER_TID;
		},
	},
	{
		name: "the scouts of an AI team report",
		apply: (p) => {
			p.aiScoutingReports = makeAiReports(AI_TID, REPORT_PRECISION);
		},
	},
	{
		name: "the scouts of another AI team report",
		apply: (p) => {
			p.aiScoutingReports = makeAiReports(OTHER_AI_TID, REPORT_PRECISION);
		},
	},
	{
		name: "the scouts of an AI team report again",
		apply: (p) => {
			p.aiScoutingReports = makeAiReports(AI_TID, REPORT_PRECISION, {
				count: 3,
				season: SEASON - 1,
				first: 7,
			});
		},
	},
	{
		name: "a report of the scouts is changed in place",
		apply: (p) => {
			p.aiScoutingReports = makeAiReports(AI_TID, REPORT_PRECISION);
			p.aiScoutingReports[AI_TID]![0]!.count = 2;
		},
	},
	{
		name: "a report of the scouts is added in place",
		apply: (p) => {
			p.aiScoutingReports = makeAiReports(AI_TID, REPORT_PRECISION);
			p.aiScoutingReports[AI_TID]!.push({
				season: SEASON - 1,
				precision: REPORT_PRECISION,
				count: 1,
				first: 100,
			});
		},
	},
	{
		name: "the reports in a file are junk",
		apply: (p) => {
			Reflect.set(p, "aiScoutingReports", {
				[AI_TID]: [null, 4, { season: "x" }, { season: SEASON }],
			});
		},
	},
	{
		name: "the reports in a file are not a list",
		apply: (p) => {
			Reflect.set(p, "aiScoutingReports", { [AI_TID]: "none" });
		},
	},
	...(["precision", "count", "first", "season"] as const).map(
		(field): Mutation => ({
			name: `a report of the scouts changes its ${field}`,
			setup: (p) => {
				p.aiScoutingReports = makeAiReports(AI_TID, REPORT_PRECISION, {
					count: 2,
					first: 5,
				});
			},
			apply: (p) => {
				const report = p.aiScoutingReports?.[AI_TID]?.[0];
				if (typeof report === "object" && report !== null) {
					report[field] += field === "season" ? -1 : 1;
				}
			},
		}),
	),
	...(["precision", "deliveredSeason"] as const).map((field): Mutation => ({
		name: `a report of the user changes its ${field}`,
		setup: (p) => {
			p.scoutingReports = [makeScoutingReport(USER_TID, REPORT_PRECISION)];
		},
		apply: (p) => {
			const report = p.scoutingReports?.[0];
			if (report) {
				report[field] -= field === "precision" ? 0.01 : 1;
			}
		},
	})),
	{
		name: "the season changes",
		apply: () => g.setWithoutSavingToDB("season", SEASON + 1),
	},
	{
		name: "the phase changes",
		apply: () => g.setWithoutSavingToDB("phase", PHASE.DRAFT),
	},
	{
		name: "the league began later",
		apply: () => g.setWithoutSavingToDB("startingSeason", SEASON - 1),
	},
	{
		name: "a season has fewer games",
		apply: () => g.setWithoutSavingToDB("numGames", 8),
	},
	{
		name: "the scouting seed changes",
		apply: () => g.setWithoutSavingToDB("scoutingSeed", 99),
	},
	{
		name: "another league is opened",
		apply: () => g.setWithoutSavingToDB("lid", 2),
	},
	{
		name: "the user takes another team",
		apply: () => g.setWithoutSavingToDB("userTids", [AI_TID]),
	},
	{
		name: "the user takes more teams",
		apply: () => g.setWithoutSavingToDB("userTids", [USER_TID, AI_TID]),
	},
	{
		name: "auto play starts",
		apply: () => startAutoPlay(SEASON + 1, PHASE.PLAYOFFS),
	},
	{
		name: "spectator mode starts",
		apply: () => g.setWithoutSavingToDB("spectator", true),
	},
];

const TEAMS = [USER_TID, AI_TID, OTHER_AI_TID, PUBLIC_TID];
const PURPOSES: Purpose[] = ["display", "ai"];

const freshPlayer = () => {
	const p = structuredClone(basePlayer);
	p.scoutingReports = [];
	return p;
};

describe("a cached context is the one that would be built", () => {
	for (const mutation of mutations) {
		test(mutation.name, () => {
			const { cached } = makeCache();
			for (const purpose of PURPOSES) {
				const p = freshPlayer();
				mutation.setup?.(p);
				for (const tid of TEAMS) {
					cached(p, tid, DEFAULT_LEVEL, purpose);
				}
				mutation.apply(p);
				for (const tid of TEAMS) {
					assert.deepEqual(
						cached(p, tid, DEFAULT_LEVEL, purpose),
						getSdContext(p, tid, DEFAULT_LEVEL, purpose),
						`team ${tid}, ${purpose}`,
					);
				}
			}
		});
	}

	test("a random walk through all of them, for several players and teams", () => {
		const { builds, cached } = makeCache();
		const random = makeSeededRandom(WALK_SEED);
		const pick = <T>(items: readonly T[]) =>
			items[Math.floor(random() * items.length)]!;
		const players = [freshPlayer(), freshPlayer(), freshPlayer()];
		for (let step = 0; step < WALK_STEPS; step++) {
			const p = pick(players);
			if (random() < 0.5) {
				pick(mutations).apply(p);
			}
			const tid = pick(TEAMS);
			const purpose = pick(PURPOSES);
			const level = random() < 0.1 ? DEFAULT_LEVEL + 1 : DEFAULT_LEVEL;
			assert.deepEqual(
				cached(p, tid, level, purpose),
				getSdContext(p, tid, level, purpose),
				`step ${step}`,
			);
		}
		assert.isBelow(builds.count, WALK_STEPS);
	});
});

describe("a context that is still good is handed back as it was", () => {
	test("for the same player, team, level and purpose", () => {
		const { builds, cached } = makeCache();
		const p = freshPlayer();
		const first = cached(p, AI_TID, DEFAULT_LEVEL, "ai");
		for (let i = 0; i < 5; i++) {
			assert.strictEqual(cached(p, AI_TID, DEFAULT_LEVEL, "ai"), first);
		}
		assert.strictEqual(builds.count, 1);
	});

	test("while others are asked for in between", () => {
		const { builds, cached } = makeCache();
		const p = freshPlayer();
		const other = freshPlayer();
		const first = cached(p, AI_TID, DEFAULT_LEVEL, "ai");
		cached(p, OTHER_AI_TID, DEFAULT_LEVEL, "ai");
		cached(p, AI_TID, DEFAULT_LEVEL, "display");
		cached(other, AI_TID, DEFAULT_LEVEL, "ai");
		assert.strictEqual(cached(p, AI_TID, DEFAULT_LEVEL, "ai"), first);
		assert.strictEqual(builds.count, 4);
	});

	test("a copy of the player is another player", () => {
		const { builds, cached } = makeCache();
		const p = freshPlayer();
		cached(p, AI_TID, DEFAULT_LEVEL, "ai");
		const copy = structuredClone(p);
		assert.deepEqual(
			cached(copy, AI_TID, DEFAULT_LEVEL, "ai"),
			cached(p, AI_TID, DEFAULT_LEVEL, "ai"),
		);
		assert.strictEqual(builds.count, 2);
	});

	test("a change that the context does not read is not a reason to build it again", () => {
		const { builds, cached } = makeCache();
		const p = freshPlayer();
		const first = cached(p, AI_TID, DEFAULT_LEVEL, "ai");
		Reflect.set(p, "note", "scouted twice");
		Reflect.set(p, "value", 77);
		assert.strictEqual(cached(p, AI_TID, DEFAULT_LEVEL, "ai"), first);
		assert.strictEqual(builds.count, 1);
	});

	test("a report of another team is not a reason either", () => {
		const { builds, cached } = makeCache();
		const p = freshPlayer();
		p.aiScoutingReports = makeAiReports(AI_TID, REPORT_PRECISION);
		const first = cached(p, OTHER_AI_TID, DEFAULT_LEVEL, "ai");
		p.aiScoutingReports = makeAiReports(AI_TID, REPORT_PRECISION, { count: 4 });
		assert.strictEqual(cached(p, OTHER_AI_TID, DEFAULT_LEVEL, "ai"), first);
		assert.strictEqual(builds.count, 1);
	});
});

describe("what a cache holds is bounded", () => {
	test("every slot is dropped when there are too many, and what is asked for is still right", () => {
		const maxSlots = 6;
		const { builds, cached } = makeCache(maxSlots);
		const players = [freshPlayer(), freshPlayer()];
		for (let pass = 0; pass < 5; pass++) {
			for (const p of players) {
				for (const tid of TEAMS) {
					assert.deepEqual(
						cached(p, tid, DEFAULT_LEVEL, "ai"),
						getSdContext(p, tid, DEFAULT_LEVEL, "ai"),
					);
				}
			}
		}
		const slotsAsked = players.length * TEAMS.length;
		assert.isAbove(builds.count, slotsAsked);
		assert.isAtMost(builds.count, 5 * slotsAsked);
	});

	test("a cache that is not full never drops one", () => {
		const { builds, cached } = makeCache(MAX_SLOTS);
		const p = freshPlayer();
		for (let pass = 0; pass < 5; pass++) {
			for (const tid of TEAMS) {
				cached(p, tid, DEFAULT_LEVEL, "ai");
			}
		}
		assert.strictEqual(builds.count, TEAMS.length);
	});
});
