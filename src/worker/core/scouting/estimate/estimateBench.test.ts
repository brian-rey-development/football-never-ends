import { beforeAll, test } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import { PUBLIC_TID } from "@fne/football/scouting";
import { estimateRatings } from "./liveEstimator.ts";
import { PLAYER } from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import { last } from "@fne/kernel";
import { getCpuMs, getEnv } from "../../../../test/helpers.ts";
import { setScoutingLevels } from "../../../../test/setScoutingLevels.ts";
import g from "../../../util/g.ts";
import {
	BENCH_AI_TID,
	BENCH_SEASON,
	BENCH_USER_TID,
	makeBenchPlayers,
	setUpBenchLeague,
	withUserReports,
} from "../../../../test/scouting/estimateBenchKit.ts";
// Run with BENCH_ESTIMATE=1. Times estimates of players the cache has not seen, which is what the first use of a player costs.
const enabled = getEnv("BENCH_ESTIMATE") !== undefined;

const NUM_RUNS = 7;
const FIRST_LEAGUE_ID = 100;
const DRAFT_AGE = 19;
const REPORTS = 2;
const GAMES_PER_SEASON = 16;

let players: Player[];

const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[xs.length >> 1]!;

type Run = (p: Player) => unknown;

// Every run is a league of its own, which is how the estimates of the run before are kept from being found
const time = (label: string, run: Run, source: () => Player[]) => {
	if (!label.includes(getEnv("BENCH_ONLY") ?? "")) {
		return;
	}
	const times: number[] = [];
	for (let i = 0; i < NUM_RUNS; i++) {
		g.setWithoutSavingToDB("lid", FIRST_LEAGUE_ID + i);
		setScoutingLevels({
			[BENCH_USER_TID]: DEFAULT_LEVEL,
			[BENCH_AI_TID]: DEFAULT_LEVEL,
		});
		const batch = source();
		const start = getCpuMs();
		for (const p of batch) {
			run(p);
		}
		times.push(getCpuMs() - start);
	}
	console.log(
		`[bench] ${label} median=${median(times).toFixed(1)}ms min=${Math.min(...times).toFixed(1)}ms`,
	);
};

const estimate =
	(
		tid: number,
		purpose: "ai" | "display",
		ovrs: boolean,
		intervals: boolean,
	): Run =>
	(p) =>
		estimateRatings(p, last(p.ratings), tid, DEFAULT_LEVEL, {
			purpose,
			ovrs,
			intervals,
		});

const onRoster = (p: Player): Player => ({
	...p,
	tid: BENCH_AI_TID,
	stats: Array.from({ length: BENCH_SEASON - p.draft.year + 1 }, (_, i) => ({
		season: p.draft.year + i,
		tid: BENCH_AI_TID,
		playoffs: false,
		gp: GAMES_PER_SEASON,
		gs: i % 2 === 0 ? GAMES_PER_SEASON : 0,
	})) as Player["stats"],
});

const asProspect = (p: Player): Player => ({
	...p,
	tid: PLAYER.UNDRAFTED,
	draft: { ...p.draft, year: BENCH_SEASON },
	born: { ...p.born, year: BENCH_SEASON - DRAFT_AGE },
});

beforeAll(async () => {
	if (!enabled) {
		return;
	}
	setUpBenchLeague();
	players = await makeBenchPlayers();
});

// Each row says what it reads, and the AI never reads an interval, so only what is shown to the user gets them
test.runIf(enabled)("cold estimates", async () => {
	const stop = await startProfile();
	const plain = () => players;
	time(
		"AI perception of its own roster, with ovrs",
		estimate(BENCH_AI_TID, "ai", true, false),
		() => players.map(onRoster),
	);
	time(
		"AI perception of a veteran with 6 seasons of reports",
		estimate(BENCH_AI_TID, "ai", false, false),
		() => players.map((p) => seasoned(onRoster(p))),
	);
	time(
		"AI perception of draft prospects",
		estimate(BENCH_AI_TID, "ai", false, false),
		() => players.map(asProspect),
	);
	time(
		"AI perception of players it has no history with",
		estimate(BENCH_AI_TID, "ai", false, false),
		plain,
	);
	time(
		"market (public) estimate",
		estimate(PUBLIC_TID, "ai", false, false),
		plain,
	);
	time(
		"user view, full, no reports",
		estimate(BENCH_USER_TID, "display", true, true),
		plain,
	);
	time(
		"user view, full, 2 reports",
		estimate(BENCH_USER_TID, "display", true, true),
		() => players.map((p) => withUserReports(p, REPORTS)),
	);
	await stop();
});

const WARM_TEAMS = [1, 2, 3, 4, 5, 6, 7, 8];
const WARM_PASSES = Number(getEnv("BENCH_PASSES") ?? 15);

const AI_REPORT_SEASONS = 6;
const AI_REPORTS_PER_SEASON = 3;
const AI_REPORT_PRECISION = 0.02;
const INJURY_EVERY = 5;
const INJURY_GAMES = 12;

// A veteran of a league that has run for years, with the playoff rows, the injuries and the reports of every team that the later seasons add
const seasoned = (p: Player): Player => {
	const stats = p.stats.flatMap((row, i) =>
		i % 2 === 0 ? [row, { ...row, playoffs: true, gs: 2, gp: 2 }] : [row],
	);
	return {
		...p,
		stats,
		injuries: p.stats
			.filter((_, i) => i % INJURY_EVERY === 0)
			.map((row) => ({
				season: row.season,
				games: INJURY_GAMES,
			})) as Player["injuries"],
		aiScoutingReports: Object.fromEntries(
			WARM_TEAMS.map((tid) => [
				tid,
				Array.from({ length: AI_REPORT_SEASONS }, (_, i) => ({
					season: BENCH_SEASON - i,
					precision: AI_REPORT_PRECISION,
					count: AI_REPORTS_PER_SEASON,
					first: (BENCH_SEASON - i) * 100,
				})),
			]),
		),
	};
};

const freshCopy = (p: Player): Player => ({
	...p,
	stats: p.stats.map((row) => ({ ...row })),
	injuries: p.injuries?.map((injury) => ({ ...injury })) ?? [],
});

// What a lookup costs when the estimate is cached, which is what most lookups of a league are. Every team looks at every player, in passes. A pass over copies is what a new day of free agency does when the players are read from the database again. The least of the passes is the figure to read, because the machine's other work only ever adds to a pass.
const warmLookups = (label: string, source: (p: Player) => Player) => {
	const options = { purpose: "ai", ovrs: false, intervals: false } as const;
	g.setWithoutSavingToDB("lid", FIRST_LEAGUE_ID);
	setScoutingLevels(
		Object.fromEntries(WARM_TEAMS.map((tid) => [tid, DEFAULT_LEVEL])),
	);
	const base = players.map((p) => seasoned(onRoster(p)));
	const pass = (batch: Player[]) => {
		for (const p of batch) {
			for (const tid of WARM_TEAMS) {
				estimateRatings(p, last(p.ratings), tid, DEFAULT_LEVEL, options);
			}
		}
	};
	pass(base);
	const times: number[] = [];
	for (let i = 0; i < WARM_PASSES; i++) {
		const batch = base.map(source);
		const start = getCpuMs();
		pass(batch);
		times.push(getCpuMs() - start);
	}
	const lookups = players.length * WARM_TEAMS.length;
	const perLookup = (ms: number) => ((ms * 1000) / lookups).toFixed(2);
	console.log(
		`[bench] ${label} min=${perLookup(Math.min(...times))}us median=${perLookup(median(times))}us per lookup`,
	);
};

const WARM_TIMEOUT_MS = 60_000;

type CpuProfileModule = {
	startCpuProfile: (outputPath: string) => Promise<() => Promise<void>>;
};

// Outside of src, so it can use Node types. The specifier is a variable so the web type check does not follow it.
const CPU_PROFILE_MODULE = "../../../../tools/profile/cpuProfile.ts";

// BENCH_CPU=path writes a CPU profile of the cached lookups, to read with tools/profile
const startProfile = async () => {
	const path = getEnv("BENCH_CPU");
	if (path === undefined) {
		return async () => {};
	}
	const { startCpuProfile } = (await import(
		/* @vite-ignore */ CPU_PROFILE_MODULE
	)) as CpuProfileModule;
	return startCpuProfile(path);
};

test.runIf(enabled)(
	"warm lookups",
	async () => {
		const stop = await startProfile();
		warmLookups("cached lookups, same players", (p) => p);
		warmLookups("cached lookups, players read again", freshCopy);
		await stop();
	},
	WARM_TIMEOUT_MS,
);
