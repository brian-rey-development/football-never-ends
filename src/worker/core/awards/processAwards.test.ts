import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import { defaultAwards } from "../../../common/defaultGameAttributes.ts";
import type { Player } from "../../../common/types/player.ts";
import { mockIDBLeague, resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import develop from "../player/develop.ts";
import { getPlayers } from "./getPlayers.ts";
import { processAwards } from "./processAwards.ts";
import addStatsRow from "../player/addStatsRow.ts";
import playerGenerate from "../player/generate.ts";
import teamGenerate from "../team/generate.ts";
import genSeasonRow from "../team/genSeasonRow.ts";

const SEED = 7;
const NUM_TEAMS = 32;
const PLAYERS_PER_TEAM = 20;
const NUM_FREE_AGENTS = 60;
const LAST_SEASON_ONLY_EVERY = 7;
const NAN_SCORE_EVERY = 11;
const RELEASED_STAT_BOOST = 3;
const EARLIER_SEASONS_EVERY = 3;
const EARLIER_STAT_BOOST = 5;
const TRADED_EVERY = 5;
const GAMES_PLAYED = 10;
const MAX_STAT = 50;
const REGULAR_SEASON = new Set(["regularSeason"] as const);

// Every stat the football All-League formulas read
const STAT_KEYS = [
	"defSk",
	"defTckLoss",
	"defTckAst",
	"defTckSolo",
	"defFmbFrc",
	"defFmbRec",
	"defInt",
	"defPssDef",
	"rusYds",
	"rusTD",
	"fmbLost",
	"pssYds",
	"pssTD",
	"pssInt",
	"recYds",
	"recTD",
	"pbw",
	"rbw",
	"pba",
	"rba",
	"fg0",
	"fg20",
	"fg30",
	"fg40",
	"fg50",
	"pntYds",
];

// Varied and with some ties, which checks that dropping players keeps the order of tied players. Some players get a NaN score, which processAwards treats as -Infinity.
const fillStats = (p: Player, boost: number) => {
	const row = p.stats.at(-1) as unknown as Record<string, number>;
	row.gp = GAMES_PLAYED;
	for (const [i, key] of STAT_KEYS.entries()) {
		row[key] = boost * ((p.pid * 31 + i * 17) % MAX_STAT);
	}
	if (p.pid % NAN_SCORE_EVERY === 0) {
		for (const key of STAT_KEYS) {
			row[key] = Number.NaN;
		}
	}
};

const makePlayer = (pid: number, tid: number) => {
	const season = g.get("season");
	const p = playerGenerate(tid, 25, season - 3, true);
	develop(p, 0);
	return { ...p, pid } as Player;
};

const isLastSeasonOnly = (pid: number) =>
	pid % LAST_SEASON_ONLY_EVERY === 0 && pid < NUM_TEAMS * PLAYERS_PER_TEAM;

const hasEarlierSeasons = (pid: number) => pid % EARLIER_SEASONS_EVERY === 0;
const wasTraded = (pid: number) => pid % TRADED_EVERY === 0;

const addSeason = (p: Player, season: number, boost: number, tid = p.tid) => {
	addStatsRow(p, season, false);
	p.stats.at(-1)!.tid = tid;
	fillStats(p, boost);
};

// Better seasons before this one, and a second team in this one, so a winner picked from anything but this season's rows would be a different player
const makeRosterPlayer = (pid: number, tid: number) => {
	const p = makePlayer(pid, tid);
	const season = g.get("season") - (isLastSeasonOnly(pid) ? 1 : 0);
	if (hasEarlierSeasons(pid)) {
		addSeason(p, season - 2, EARLIER_STAT_BOOST);
		addSeason(p, season - 1, EARLIER_STAT_BOOST);
	}
	if (wasTraded(pid)) {
		addSeason(p, season, 1, (tid + 1) % NUM_TEAMS);
	}
	addSeason(p, season, 1);
	return p;
};

// Half were released after playing this season, so they have stats and can win. The other half never played.
const makeFreeAgent = (pid: number, i: number) => {
	const p = makePlayer(pid, i % NUM_TEAMS);
	if (i % 2 === 0) {
		addStatsRow(p, g.get("season"), false);
		fillStats(p, RELEASED_STAT_BOOST);
	}
	return { ...p, tid: PLAYER.FREE_AGENT };
};

const makePlayers = () => {
	const players: Player[] = [];
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		for (let i = 0; i < PLAYERS_PER_TEAM; i++) {
			players.push(makeRosterPlayer(players.length, tid));
		}
	}
	for (let i = 0; i < NUM_FREE_AGENTS; i++) {
		players.push(makeFreeAgent(players.length, i));
	}
	return players;
};

const runAllLeague = (winnersOnly: boolean) =>
	processAwards({
		awards: [defaultAwards.all],
		extraStatRanges: [],
		extraStats: [],
		numPlayersPerIndividualAward: 1,
		season: g.get("season"),
		statOverridesByMatchup: undefined,
		winnersOnly,
	});

const getWinnerPids = async (winnersOnly: boolean) => {
	const { realizedAwards } = await runAllLeague(winnersOnly);
	const award = realizedAwards[0]?.[0];
	if (award?.numTeams === undefined) {
		throw new Error("Expected a team award");
	}
	return award.winner.map((players) => players.map((p) => p.pid));
};

const loadAwardPlayers = async (winnersOnly: boolean) => {
	const { players } = await getPlayers(
		g.get("season"),
		REGULAR_SEASON,
		undefined,
		undefined,
		{ winnersOnly },
	);
	return players;
};

const restoreMathRandom = (() => {
	const original = Math.random;
	return () => {
		Math.random = original;
	};
})();

beforeAll(async () => {
	Math.random = makeSeededRandom(SEED);
	resetG();
	const teams = helpers.getTeamsDefault().map(teamGenerate);
	await resetCache({
		players: makePlayers(),
		teams,
		teamSeasons: teams.map((t) => genSeasonRow(t)),
	});
	idb.league = mockIDBLeague();
	local.playerOvrMeanStdStale = true;
});

afterAll(restoreMathRandom);

describe("processAwards winnersOnly", () => {
	test("picks the same All-League teams as a full run", async () => {
		const full = await getWinnerPids(false);
		assert.isAbove(full.flat().length, 0);
		assert.deepEqual(await getWinnerPids(true), full);
	});

	test("released free agents who played this season can still win", async () => {
		const winners = new Set((await getWinnerPids(true)).flat());
		const freeAgents = await idb.cache.players.indexGetAll(
			"playersByTid",
			PLAYER.FREE_AGENT,
		);
		assert.isTrue(freeAgents.some((p) => winners.has(p.pid)));
	});

	test("only formats players with stats this season, without display ratings", async () => {
		const full = await loadAwardPlayers(false);
		const fast = await loadAwardPlayers(true);
		const fastPids = new Set(fast.map((p) => p.pid));
		const lastSeasonOnly = full.filter((p) => isLastSeasonOnly(p.pid));
		assert.isAbove(lastSeasonOnly.length, 0);
		assert.isTrue(lastSeasonOnly.every((p) => !fastPids.has(p.pid)));
		assert.isBelow(fast.length, full.length);
		assert.isTrue(fast.every((p) => p.ratings.at(-1)?.ovr === undefined));
	});

	test("formats this season's rows only and scores them like a full run", async () => {
		const season = g.get("season");
		const full = new Map(
			(await loadAwardPlayers(false)).map((p) => [p.pid, p]),
		);
		const fast = await loadAwardPlayers(true);
		const careers = fast.filter((p) => hasEarlierSeasons(p.pid));
		assert.isAbove(careers.length, 0);
		assert.isTrue(fast.some((p) => wasTraded(p.pid)));
		for (const p of fast) {
			assert.isTrue(p.stats.every((row) => row.season === season));
			assert.deepEqual(
				p.currentStats.regularSeason,
				full.get(p.pid)!.currentStats.regularSeason,
			);
		}
	});

	test("returns no players, since they lack the display ratings", async () => {
		const { players } = await runAllLeague(true);
		assert.lengthOf(players, 0);
	});

	test("refuses awards whose winners it could change", async () => {
		const unsafe = [
			defaultAwards.mvp,
			{ ...defaultAwards.all, rookie: true as const },
		];
		for (const award of unsafe) {
			let caught: unknown;
			try {
				await processAwards({
					awards: [award],
					extraStatRanges: [],
					extraStats: [],
					numPlayersPerIndividualAward: 1,
					season: g.get("season"),
					statOverridesByMatchup: undefined,
					winnersOnly: true,
				});
			} catch (error_) {
				caught = error_;
			}
			assert.instanceOf(caught, Error);
		}
	});
});
