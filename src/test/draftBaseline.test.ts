import { makeSeededRandom } from "@fne/kernel";
import "fake-indexeddb/auto";
import { afterAll, describe, test } from "vitest";
import { PLAYER } from "../common/constants.ts";
import { settled } from "../worker/core/college/runtime/calendar.ts";
import college from "../worker/core/college/index.ts";
import { cleanup, createAndSim } from "./smoke-helpers.ts";
import { setStaleRowChecks } from "../worker/db/CacheIndexes.ts";
import { idb } from "../worker/db/idb.ts";
import g from "../worker/util/g.ts";
import { envFlag, envInteger, writeText } from "./engine/calibrationNode.ts";
import {
	baselineFigures,
	toBaselinePick,
} from "../../analysis/calibration-college/baselinePicks.ts";
import {
	draftTargets,
	type Pick,
} from "../../analysis/calibration-college/draftTargets.ts";
import remove from "../worker/core/player/remove.ts";

// Run with DRAFT_BASELINE=1. Measures in today's game the draft figures that targets.json holds for the real league. With BASELINE_COLLEGE=1 the league has no generated classes and every draft is fed by the college league, and the figures go to their own file.
const FROM_COLLEGE = envFlag("BASELINE_COLLEGE");
const OUTPUT = new URL(
	`../../analysis/calibration-college/${FROM_COLLEGE ? "baseline-college" : "baseline"}.json`,
	import.meta.url,
);
const TIMEOUT_MS = 60 * 60 * 1000;
const STARTING_SEASON = 2016;
const DEFAULT_SEASONS = 16;
const DEFAULT_SEED = 1;
const MIN_FOLLOW_UP_SEASONS = 8;

const feedFromCollege = async () => {
	const prospects = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);
	await remove(prospects.map((p) => p.pid));
	g.setWithoutSavingToDB("collegeLeague", true);
	college.onLeagueOpen();
	await settled();
};

const simulate = async (numSeasons: number, seed: number) => {
	const original = Math.random;
	const restoreChecks = setStaleRowChecks(false);
	Math.random = makeSeededRandom(seed);
	try {
		await createAndSim({
			numSeasons,
			afterCreate: FROM_COLLEGE ? feedFromCollege : undefined,
		});
		await settled();
		await idb.cache.flush();
	} finally {
		Math.random = original;
		restoreChecks();
	}
};

const readPicks = async () => {
	const picks: Pick[] = [];
	const players = await idb.league.transaction("players").store.getAll();
	for (const p of players) {
		const pick = toBaselinePick(p, g.get("numActiveTeams"));
		if (pick && pick.season >= STARTING_SEASON) {
			picks.push(pick);
		}
	}
	return picks;
};

const mean = (values: number[]) =>
	values.length === 0
		? 0
		: values.reduce((sum, value) => sum + value, 0) / values.length;

const MIN_RETIRE_AGE = 26;
const ROUNDS = 7;
const YOUNG_UNTIL = 24;
const PRIME_UNTIL = 29;

type Row = Awaited<ReturnType<typeof allPlayers>>[number];

const allPlayers = () => idb.league.transaction("players").store.getAll();

const ovrOf = (p: Row) => p.ratings.at(-1)!.ovr;

const group = (rows: Row[]) => ({
	count: rows.length,
	ovr: mean(rows.map(ovrOf)),
});

// Who is on a roster at the end of the run, by how he arrived and by age, to tell a stronger class from a larger supply of players
const rosterFigures = (rostered: Row[], lastSeason: number) => {
	const age = (p: Row) => lastSeason - p.born.year;
	return {
		all: group(rostered),
		drafted: group(rostered.filter((p) => p.draft.round > 0)),
		undrafted: group(rostered.filter((p) => p.draft.round === 0)),
		young: group(rostered.filter((p) => age(p) <= YOUNG_UNTIL)),
		prime: group(
			rostered.filter((p) => age(p) > YOUNG_UNTIL && age(p) <= PRIME_UNTIL),
		),
		old: group(rostered.filter((p) => age(p) > PRIME_UNTIL)),
	};
};

const playedIn = (p: Row, season: number) =>
	p.stats.some((row) => row.season === season && !row.playoffs && row.tid >= 0);

const ovrIn = (p: Row, season: number) =>
	p.ratings.findLast((row) => row.season === season)?.ovr;

// Talent on the field in each season, which shows whether the level settles or keeps moving
const talentBySeason = (players: Row[], lastSeason: number) =>
	Array.from({ length: lastSeason - STARTING_SEASON + 1 }, (_, i) => {
		const season = STARTING_SEASON + i;
		const rated = players
			.filter((p) => playedIn(p, season))
			.map((p) => ovrIn(p, season))
			.filter((ovr) => ovr !== undefined);
		return { season, count: rated.length, ovr: mean(rated) };
	});

const YEARS_FOLLOWED = [1, 2, 3, 5];

// How far a pick's overall moved from his draft to each later season, for those still rated then. It tells a class that arrives stronger from one that grows more.
const growthOf = (picks: Row[], years: number) => {
	const gains = picks
		.map((p) => {
			const later = ovrIn(p, p.draft.year + years);
			return later === undefined ? undefined : later - p.draft.ovr;
		})
		.filter((gain) => gain !== undefined);
	return { count: gains.length, gain: mean(gains) };
};

const growthByRound = (picked: Row[]) =>
	Array.from({ length: ROUNDS }, (_, i) => {
		const picks = picked.filter((p) => p.draft.round === i + 1);
		return {
			ageAtDraft: mean(picks.map((p) => p.draft.year - p.born.year)),
			after: YEARS_FOLLOWED.map((years) => growthOf(picks, years)),
		};
	});

// Points and yards a team game, which say whether a change in talent moved the game itself
const scoringBySeason = async (lastSeason: number) => {
	const rows = await idb.league.transaction("teamStats").store.getAll();
	return Array.from({ length: lastSeason - STARTING_SEASON + 1 }, (_, i) => {
		const season = STARTING_SEASON + i;
		const played = rows.filter((row) => row.season === season && !row.playoffs);
		const games = played.reduce((sum, row) => sum + row.gp, 0);
		const per = (key: "pts" | "pssYds" | "rusYds") =>
			played.reduce((sum, row) => sum + row[key], 0) / games;
		return {
			season,
			pts: per("pts"),
			pssYds: per("pssYds"),
			rusYds: per("rusYds"),
		};
	});
};

// What the drafts did to the league by the end of the run: the talent each round brought in, the talent on rosters and how many players wait unsigned
const leagueFigures = async (lastSeason: number) => {
	const players = await allPlayers();
	const freeAgents = players.filter((p) => p.tid === PLAYER.FREE_AGENT);
	const picked = players.filter((p) => p.draft.year >= STARTING_SEASON);
	return {
		rostered: rosterFigures(
			players.filter((p) => p.tid >= 0),
			lastSeason,
		),
		playedBySeason: talentBySeason(players, lastSeason),
		growthByRound: growthByRound(picked.filter((p) => p.draft.round > 0)),
		undraftedPerClass:
			picked.filter((p) => p.draft.round === 0 && p.tid !== PLAYER.COLLEGE)
				.length /
			(lastSeason - STARTING_SEASON + 1),
		scoringBySeason: await scoringBySeason(lastSeason),
		freeAgents: freeAgents.length,
		freeAgentsFromCollege: freeAgents.filter((p) => p.collegeCareer).length,
		freeAgentsTooYoungToRetire: freeAgents.filter(
			(p) => lastSeason - p.born.year < MIN_RETIRE_AGE,
		).length,
		draftOvrByRound: Array.from({ length: ROUNDS }, (_, i) =>
			mean(
				picked.filter((p) => p.draft.round === i + 1).map((p) => p.draft.ovr),
			),
		),
		draftPotByRound: Array.from({ length: ROUNDS }, (_, i) =>
			mean(
				picked.filter((p) => p.draft.round === i + 1).map((p) => p.draft.pot),
			),
		),
	};
};

const runDraftBaseline = async () => {
	const numSeasons = envInteger("BASELINE_SEASONS") ?? DEFAULT_SEASONS;
	const seed = envInteger("BASELINE_SEED") ?? DEFAULT_SEED;
	await simulate(numSeasons, seed);
	const lastDraft = STARTING_SEASON + numSeasons - 1;
	const draft = { first: STARTING_SEASON, last: lastDraft };
	const outcome = {
		first: STARTING_SEASON,
		last: lastDraft - MIN_FOLLOW_UP_SEASONS,
	};
	const picks = await readPicks();
	const baseline = {
		seed,
		numSeasons,
		windows: { draft, outcome },
		league: await leagueFigures(lastDraft),
		...baselineFigures(
			draftTargets(picks, [], { draft, outcome, prior: draft }),
		),
	};
	await writeText(OUTPUT, `${JSON.stringify(baseline, null, "\t")}\n`);
	console.log(
		`[draftBaseline] wrote ${picks.length} picks to ${OUTPUT.pathname}`,
	);
};

describe.skipIf(!envFlag("DRAFT_BASELINE"))("draft baseline", () => {
	test("football", { timeout: TIMEOUT_MS }, runDraftBaseline);
	afterAll(cleanup);
});
