import "fake-indexeddb/auto";
import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import type { EventBBGM } from "../../../../../common/types/events.ts";
import { cleanup } from "../../../../../test/smoke-helpers.ts";
import api from "../../../../api/index.ts";
import { idb } from "../../../../db/idb.ts";
import g from "../../../../util/g.ts";
import { makeTrade, rosterOf } from "../../testing/tradeFixtures.ts";
import { freshExecutives, openTestLeague } from "../../testing/testLeague.ts";
import { clearSeasonFacts, loadSeasonFactsRange } from "./seasonFacts.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../../test/timeouts.ts";
import remove from "../../../league/remove.ts";

const AI_A = 1;
const AI_B = 2;
const YEARS_LATER = 3;

beforeAll(openTestLeague, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

beforeEach(async () => {
	clearSeasonFacts();
	await freshExecutives();
});

const tradeEids = async (first: number, last: number) =>
	(await loadSeasonFactsRange(first, last))
		.flatMap((f) => f.events)
		.filter((event) => event.type === "trade")
		.map((event) => event.eid);

// Moves the league clock on, so the season the trade was made in is a finished one that the memo keeps
const tradeInFinishedSeason = async () => {
	const season = g.get("season");
	const a = (await rosterOf(AI_A))[0]!;
	const b = (await rosterOf(AI_B))[0]!;
	const undo = await makeTrade(
		{ tid: AI_A, pids: [a.pid] },
		{ tid: AI_B, pids: [b.pid] },
	);
	g.setWithoutSavingToDB("season", season + YEARS_LATER);
	return { season, undo };
};

describe("a finished season's facts", () => {
	test("an undone trade is gone from them", async () => {
		const { season, undo } = await tradeInFinishedSeason();
		try {
			assert.lengthOf(await tradeEids(season, season), 1);

			assert.isTrue(await undo());
			assert.lengthOf(await tradeEids(season, season), 0);
		} finally {
			g.setWithoutSavingToDB("season", season);
		}
	});

	test("deleting old events empties them", async () => {
		const { season } = await tradeInFinishedSeason();
		try {
			await idb.cache.flush();
			assert.lengthOf(await tradeEids(season, season), 1);

			await api.main.deleteOldData({
				boxScores: false,
				events: true,
				teamStats: false,
				teamHistory: false,
				retiredPlayersUnnotable: false,
				retiredPlayers: false,
				playerStatsUnnotable: false,
				playerStats: false,
			});
			assert.lengthOf(await tradeEids(season, season), 0);
		} finally {
			g.setWithoutSavingToDB("season", season);
		}
	});

	test(
		"a league created over the same lid starts with none of the old league's",
		async () => {
			const season = g.get("season");
			const old = (await idb.cache.events.add({
				type: "trade",
				season: season - YEARS_LATER,
				tids: [AI_A, AI_B],
				pids: [],
				dpids: [],
			} as unknown as EventBBGM)) as unknown as number;
			assert.include(await tradeEids(season - YEARS_LATER, season), old);

			await remove(g.get("lid"));
			await openTestLeague();
			assert.deepStrictEqual(
				await tradeEids(g.get("season") - YEARS_LATER, g.get("season")),
				[],
			);
		},
		LEAGUE_SETUP_TIMEOUT_MS,
	);
});
