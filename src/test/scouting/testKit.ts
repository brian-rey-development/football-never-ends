import { PLAYER } from "../../common/constants.ts";
import { RATINGS, DEFAULT_LEVEL, ovr as ovrFunction } from "@fne/football";
import { PUBLIC_TID, asRecord } from "@fne/football/scouting";
import { estimateRatings } from "../../worker/core/scouting/estimate/liveEstimator.ts";
import { getReportPrecision } from "../../common/scoutingReports.ts";
import type { PlayerRatings } from "@fne/football";
import type { Player } from "../../common/types/player.ts";
import { last } from "@fne/kernel";
import {
	getEnv,
	makeScoutingReport,
	resetG,
	withSeededRandom,
} from "../helpers.ts";
import g from "../../worker/util/g.ts";
import develop from "../../worker/core/player/develop.ts";
import generate from "../../worker/core/player/generate.ts";
export const SEASON = 2016;
export const USER_TID = 0;
export const OTHER_TID = 5;
export const AI_TID = 7;
const FLAT_RATING = 50;
// The seed of the league and of the base player. The statistical tests hold for any seed, and SCOUTING_TEST_SEED runs them on another to show it.
export const SEED = Number(getEnv("SCOUTING_TEST_SEED") ?? 4711);
const LEAGUE_HISTORY_YEARS = 20;
export const RATING = "tha";
export const Z_90 = 1.645;
export const Z_50 = 0.674;

export const setUpLeague = () => {
	resetG();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("lid", 1);
	g.setWithoutSavingToDB("startingSeason", SEASON - LEAGUE_HISTORY_YEARS);
	g.setWithoutSavingToDB("scoutingSeed", SEED);
	g.setWithoutSavingToDB("userTid", USER_TID);
	g.setWithoutSavingToDB("userTids", [USER_TID]);
};

// A generated player has the potential the game gave him, and a flat one is given a potential from his age, because his ratings were made up
export type TestPlayer = Player & { pid: number; realPotential?: boolean };

// A player whose ratings are all FLAT_RATING, away from the bounds, so an estimate minus the truth is the error and nothing else
export const makeBase = (): Promise<TestPlayer> =>
	withSeededRandom(SEED, buildBase);

const buildBase = (): TestPlayer => {
	const p = generate(PLAYER.FREE_AGENT, 24, SEASON, false);
	develop(p, 0);
	const ratings = last(p.ratings);
	const row = asRecord(ratings);
	for (const key of RATINGS) {
		if (key !== "hgt" && typeof row[key] === "number") {
			row[key] = FLAT_RATING;
		}
	}
	ratings.ovr = ovrFunction(ratings, ratings.pos);
	return { ...p, pid: 1 };
};

export type CaseOptions = {
	pid: number;
	tid?: number;
	yearsInLeague?: number;
	age?: number;
	reportSeasons?: number[];
	reportCount?: number;
	reportTid?: number;
	injurySeasons?: { season: number; games: number }[];
};

export const makeCase = (
	base: TestPlayer,
	options: CaseOptions,
): TestPlayer => {
	const years = options.yearsInLeague ?? 3;
	const age = options.age ?? 24;
	const reportTid = options.reportTid ?? USER_TID;
	const seasons = options.reportSeasons ?? [];
	const copies = options.reportCount ?? 1;
	return {
		...base,
		ratings: [
			base.realPotential ? rowOf(base) : withPotential(rowOf(base), age),
		] as TestPlayer["ratings"],
		pid: options.pid,
		tid: options.tid ?? OTHER_TID,
		born: { ...base.born, year: SEASON - age },
		draft: { ...base.draft, year: SEASON - years },
		stats: [],
		injuries: (options.injurySeasons ?? []).map((injury) => ({
			...injury,
			type: "Test injury",
		})),
		scoutingReports: seasons.flatMap((season) =>
			Array.from({ length: copies }, () => ({
				...makeScoutingReport(reportTid, getReportPrecision(DEFAULT_LEVEL)),
				deliveredSeason: season,
			})),
		),
	};
};

const POTENTIAL_GAP_BEFORE_PRIME = 8;
const PRIME_AGE = 27;

// A young player can still get better and an older one is as good as he will be, which is what his potential says
const withPotential = (row: PlayerRatings, age: number) => ({
	...row,
	pot: row.ovr + (age < PRIME_AGE ? POTENTIAL_GAP_BEFORE_PRIME : 0),
});

export const rowOf = (p: TestPlayer) =>
	last(p.ratings) as unknown as PlayerRatings;

const WITH_INTERVALS = { ovrs: false, pots: false } as const;

const CHEAP = { ovrs: false, intervals: false, pots: false } as const;

export const estimateFor = (
	p: TestPlayer,
	tid: number,
	options: { level?: number; full?: boolean } = {},
) =>
	estimateRatings(p, rowOf(p), tid, options.level ?? DEFAULT_LEVEL, {
		purpose: "display",
		...(options.full ? WITH_INTERVALS : CHEAP),
	});

export const errorOf = (
	p: TestPlayer,
	tid: number,
	key = RATING,
	level = DEFAULT_LEVEL,
) =>
	estimateFor(p, tid, { level }).ratings[key]! -
	(rowOf(p) as unknown as Record<string, number>)[key]!;

export const marketErrorOf = (p: TestPlayer, key = RATING) =>
	errorOf(p, PUBLIC_TID, key);

export const sample = <T>(count: number, make: (pid: number) => T) =>
	Array.from({ length: count }, (_, i) => make(i + 1));

// Share of players whose error is inside the 90% interval their own estimate declares, or the 50% interval derived from it
export const coverage = (
	players: TestPlayer[],
	tid: number,
	z = Z_90,
	key = RATING,
) => {
	let hits = 0;
	for (const p of players) {
		const est = estimateFor(p, tid);
		const truth = (rowOf(p) as unknown as Record<string, number>)[key]!;
		if (Math.abs(est.ratings[key]! - truth) <= z * est.sds[key]!) {
			hits += 1;
		}
	}
	return hits / players.length;
};

export const setSeed = (seed: number) => {
	g.setWithoutSavingToDB("scoutingSeed", seed);
};

// What a reading's error variance was before it was brought back toward the players, from the sd that is left after (see shrink.ts). The sd left is the prior's sd times the root of the share that was not kept, so the share kept is one less the square of the ratio of the two.
export const getKeepOfSd = (priorSd: number, posteriorSd: number) => {
	if (posteriorSd >= priorSd) {
		throw new Error(
			`The sd left, ${posteriorSd}, is not under the prior's, ${priorSd}, so no share of the reading was kept`,
		);
	}
	return 1 - (posteriorSd / priorSd) ** 2;
};

export const getNoiseVarianceOfSd = (priorSd: number, posteriorSd: number) =>
	posteriorSd ** 2 / getKeepOfSd(priorSd, posteriorSd);
