import { assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../common/constants.ts";
import type { MarketPlayer } from "../../common/footballMarket.ts";
import type { TradeTeams } from "../../common/types/trade.ts";
import { getContractSummaryOrThrow } from "../core/contract/index.ts";
import develop from "../core/player/develop.ts";
import { mockIDBLeague, resetCache, resetG } from "../../test/helpers.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import local from "../util/local.ts";
import freeAgents from "./freeAgents.ts";
import { getTopPlayers } from "./newTeam.ts";
import playerView from "./player.ts";
import roster from "./roster.ts";
import trade, { augmentOffers } from "./trade.ts";
import tradingBlock from "./tradingBlock.ts";
import upcomingFreeAgents from "./upcomingFreeAgents.ts";
import playerGenerate from "../core/player/generate.ts";
import updateValues from "../core/player/updateValues.ts";
import { loadUserValueInputs } from "../core/player/userValue.ts";
import { getUserValue } from "../core/player/userValue.ts";
import teamGenerate from "../core/team/generate.ts";
import genSeasonRow from "../core/team/genSeasonRow.ts";

const NUM_PLAYERS = 25;
const USER_TID = 0;
const OTHER_TID = 1;

type Row = {
	ratings: {
		ovr: number;
		pot: number | undefined;
		ovrRange: number[];
		potRange: number[] | undefined;
	};
};

const load = async (view: { load: (args: any) => unknown }, inputs: object) =>
	(await view.load({
		inputs,
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	})) as Record<string, any>;

// The football market views send their players as estimates in footballMarket, so they are read back into the same shape as the other views
const marketRows = (out: Record<string, any>): (Row & { tid: number })[] =>
	(out.footballMarket.players as MarketPlayer[]).map((p) => ({
		tid: p.tid,
		ratings: {
			ovr: p.ovr.est,
			pot: p.pot?.est,
			ovrRange: [p.ovr.lo, p.ovr.hi],
			potRange: p.pot ? [p.pot.lo, p.pot.hi] : undefined,
		},
	}));

const meanWidth = (rows: Row[]) =>
	rows.reduce(
		(sum, p) => sum + p.ratings.ovrRange[1]! - p.ratings.ovrRange[0]!,
		0,
	) / rows.length;

// Potential is hidden for players the user's team does not own and has not scouted
const assertRange = (estimate: number, range: number[] | undefined) => {
	assert.isDefined(range);
	assert.lengthOf(range!, 2);
	assert.isAtMost(range![0]!, estimate);
	assert.isAtLeast(range![1]!, estimate);
};

const assertRanges = (rows: Row[], potKnown = true) => {
	assert.isAbove(rows.length, 0);
	for (const { ratings } of rows) {
		assertRange(ratings.ovr, ratings.ovrRange);
		if (potKnown) {
			assertRange(ratings.pot!, ratings.potRange);
		} else {
			assert.isUndefined(ratings.pot);
			assert.isUndefined(ratings.potRange);
		}
	}
};

const tradeTeams = (userPids: number[], otherPids: number[]): TradeTeams => [
	{
		tid: USER_TID,
		pids: userPids,
		pidsExcluded: [],
		dpids: [],
		dpidsExcluded: [],
	},
	{
		tid: OTHER_TID,
		pids: otherPids,
		pidsExcluded: [],
		dpids: [],
		dpidsExcluded: [],
	},
];

let contractExp: number;

beforeAll(async () => {
	resetG();
	const season = g.get("season");
	const players = [];
	for (const tid of [PLAYER.FREE_AGENT, USER_TID, OTHER_TID]) {
		for (let i = 0; i < NUM_PLAYERS; i++) {
			const p = playerGenerate(tid, 22 + i, season - 2, true);
			develop(p, 0);
			players.push({ ...p, pid: (tid + 1) * 100 + i });
		}
	}

	const teams = helpers.getTeamsDefault().map(teamGenerate);
	await resetCache({
		players,
		teams,
		teamSeasons: teams.map((t) => genSeasonRow(t)),
		trade: [{ rid: 0, teams: tradeTeams([], []) }],
	});
	idb.league = mockIDBLeague();
	local.playerOvrMean = 48;
	local.playerOvrStd = 11;
	local.playerOvrMeanStdStale = false;
	for (const p of await idb.cache.players.getAll()) {
		await updateValues(p);
		await idb.cache.players.put(p);
	}

	const [first] = await idb.cache.players.indexGetAll("playersByTid", USER_TID);
	contractExp = getContractSummaryOrThrow(first!).exp;
});

describe("views show ovr and pot as ranges", () => {
	test("free agents", async () => {
		const out = await load(freeAgents, {
			tid: PLAYER.FREE_AGENT,
			season: "current",
		});
		assertRanges(marketRows(out), false);
	});

	test("upcoming free agents", async () => {
		const out = await load(upcomingFreeAgents, { season: contractExp });
		const players = marketRows(out);
		assertRanges(players.filter((p) => p.tid === USER_TID));
		assertRanges(
			players.filter((p) => p.tid !== USER_TID),
			false,
		);
	});

	test("roster", async () => {
		const out = await load(roster, {
			tid: USER_TID,
			season: g.get("season"),
			playoffs: "regularSeason",
		});
		assertRanges(out.players);
	});

	test("trade", async () => {
		const out = await load(trade, {});
		assertRanges(out.userRoster);
		assertRanges(out.otherRoster, false);
	});

	test("trading block", async () => {
		const out = await load(tradingBlock, {});
		assertRanges(out.userRoster);
	});

	test("trade offers and summaries", async () => {
		const [offer] = await augmentOffers([tradeTeams([100], [200])]);
		assertRanges(offer!.players, false);
		assertRanges(offer!.playersUser);
	});

	test("players the team has not scouted are less certain than its own roster", async () => {
		const freeAgentRows = marketRows(
			await load(freeAgents, { tid: PLAYER.FREE_AGENT, season: "current" }),
		);
		const rosterRows = (
			await load(roster, {
				tid: USER_TID,
				season: g.get("season"),
				playoffs: "regularSeason",
			})
		).players;
		assert.isAbove(meanWidth(freeAgentRows), meanWidth(rosterRows));
	});
});

describe("lists a user sees are not ordered by the true value", () => {
	// Real values unrelated to anything the user's team can see, so an ordering by them is easy to spot
	const scrambleTrueValues = async (tid: number) => {
		const players = await idb.cache.players.indexGetAll("playersByTid", tid);
		for (const [i, p] of players.entries()) {
			await idb.cache.players.put({ ...p, value: ((i * 37) % 101) + 100 });
		}
	};

	const userOrder = async (tid: number) => {
		await loadUserValueInputs();
		const players = await idb.cache.players.indexGetAll("playersByTid", tid);
		return players
			.toSorted((a, b) => getUserValue(b) - getUserValue(a))
			.map((p) => p.pid);
	};

	test("the top players of another team", async () => {
		await scrambleTrueValues(OTHER_TID);
		const raw = await idb.cache.players.indexGetAll("playersByTid", OTHER_TID);
		const top = await getTopPlayers(raw);
		const expected = (await userOrder(OTHER_TID)).slice(0, top.length);
		assert.deepStrictEqual(
			top.map((p) => p.pid),
			expected,
		);
		const byTrueValue = raw
			.toSorted((a, b) => b.value - a.value)
			.slice(0, top.length)
			.map((p) => p.pid);
		assert.notDeepEqual(
			top.map((p) => p.pid),
			byTrueValue,
		);
	});

	test("the free agent menu on a player page", async () => {
		await scrambleTrueValues(PLAYER.FREE_AGENT);
		const out = await load(playerView, { pid: 0 });
		const children = out.customMenu.children as { path: [string, number] }[];
		const expected = await userOrder(PLAYER.FREE_AGENT);
		assert.deepStrictEqual(
			children.map((child) => child.path[1]),
			expected,
		);
	});

	test("the roster payload carries no true value", async () => {
		const out = await load(roster, {
			tid: OTHER_TID,
			season: g.get("season"),
			playoffs: "regularSeason",
		});
		for (const p of out.players) {
			assert.notProperty(p, "value");
		}
	});
});
