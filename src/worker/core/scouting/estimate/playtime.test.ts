import { afterAll, afterEach, assert, beforeAll, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import { saveWorkerState } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import { getGamesPlayed, PUBLIC_TID } from "@fne/football/scouting";
import type { ScoutingStatsRow } from "@fne/football/scouting";
import {
	estimateFor,
	makeBase,
	makeCase,
	OTHER_TID,
	RATING,
	SEASON,
	setUpLeague,
	USER_TID,
	type TestPlayer,
} from "../../../../test/scouting/testKit.ts";
import { withStats } from "../../../../test/scouting/testVeterans.ts";
const YEARS_IN_LEAGUE = 4;
const MIN_BENCH_SD_SHARE = 0.75;

const describePlaytime = (
	// A stats row of a player who played this share of a full-time season
	makeRow: (season: number, share: number) => ScoutingStatsRow,
) => {
	let base: TestPlayer;
	let restoreState: () => void;
	let defaultNumGames = 0;

	beforeAll(async () => {
		restoreState = saveWorkerState();
		setUpLeague();
		defaultNumGames = g.get("numGames");
		base = await makeBase();
	});

	afterAll(() => {
		restoreState();
	});

	afterEach(() => {
		g.setWithoutSavingToDB("phase", PHASE.PRESEASON);
		g.setWithoutSavingToDB("numGames", defaultNumGames);
	});

	const withPlaytime = (pid: number, share: number | undefined) => {
		const p = makeCase(base, { pid, yearsInLeague: YEARS_IN_LEAGUE, age: 27 });
		const first = SEASON - YEARS_IN_LEAGUE + 1;
		const seasons = Array.from(
			{ length: YEARS_IN_LEAGUE },
			(_, i) => first + i,
		);
		return withStats(
			p,
			share === undefined
				? []
				: seasons.map((season) => ({
						...makeRow(season, share),
						tid: OTHER_TID,
					})),
		);
	};

	const marketSd = (p: TestPlayer) => estimateFor(p, PUBLIC_TID).sds[RATING]!;

	describe("public evidence from playing time", () => {
		test("a full-time starter is known as well as a player from before the league was, once the season is done", () => {
			g.setWithoutSavingToDB("phase", PHASE.DRAFT);
			const starter = withPlaytime(1, 1);
			const history = withPlaytime(1, undefined);
			g.setWithoutSavingToDB("startingSeason", SEASON + 1);
			const unrecorded = marketSd(history);
			g.setWithoutSavingToDB("startingSeason", SEASON - 20);
			assert.closeTo(marketSd(starter), unrecorded, 1e-9);
		});

		test("the more he plays the better the market knows him", () => {
			const sds = [0, 0.25, 0.5, 1].map((share) =>
				marketSd(withPlaytime(1, share)),
			);
			for (let i = 1; i < sds.length; i++) {
				assert.isBelow(sds[i]!, sds[i - 1]!);
			}
		});

		test("a player who never plays is known by little more than a prospect is", () => {
			const benched = marketSd(withPlaytime(1, 0));
			const prospect = marketSd(
				makeCase(base, { pid: 1, yearsInLeague: 0, age: 22 }),
			);
			assert.isBelow(benched, prospect);
			assert.isAbove(benched, MIN_BENCH_SD_SHARE * prospect);
		});

		test("the share of games is capped at a full season", () => {
			assert.strictEqual(
				marketSd(withPlaytime(1, 1)),
				marketSd(withPlaytime(1, 2)),
			);
		});

		test("playoff games are not counted", () => {
			const p = withPlaytime(1, 0);
			const withPlayoffs = withStats(p, [
				...p.stats,
				...p.stats.map((row) => ({
					...makeRow(row.season, 1),
					playoffs: true,
				})),
			]);
			assert.strictEqual(marketSd(withPlayoffs), marketSd(p));
		});

		test("a season in progress adds nothing to what the market knows, whatever the season before was", () => {
			g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
			const rookie = withStats(
				makeCase(base, { pid: 1, yearsInLeague: 1, age: 22 }),
				[{ ...makeRow(SEASON, 1), tid: OTHER_TID }],
			);
			const prospect = makeCase(base, { pid: 1, yearsInLeague: 1, age: 22 });
			assert.strictEqual(marketSd(rookie), marketSd(prospect));
		});

		test("a league with no games in a season has no share and no unusable number", () => {
			g.setWithoutSavingToDB("phase", PHASE.DRAFT);
			g.setWithoutSavingToDB("numGames", 0);
			const sd = marketSd(withPlaytime(1, 1));
			assert.isTrue(Number.isFinite(sd));
		});

		test("games in progress do not change what the market knows until the season is done", () => {
			g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
			const early = withPlaytime(1, 0);
			const late = withStats(early, [
				...early.stats,
				{ ...makeRow(SEASON, 1), tid: OTHER_TID },
			]);
			assert.strictEqual(marketSd(late), marketSd(early));
			g.setWithoutSavingToDB("phase", PHASE.DRAFT);
			assert.isBelow(marketSd(late), marketSd(early));
		});

		test("the user's view stays inside the market's, whatever he played", () => {
			for (const share of [0, 0.4, 1]) {
				const p = withPlaytime(1, share);
				assert.deepEqual(
					estimateFor(p, USER_TID).ratings,
					estimateFor(p, PUBLIC_TID).ratings,
				);
			}
		});

		test("the sport's games-played field counts the full season as 1", () => {
			const games = getGamesPlayed(makeRow(SEASON, 1));
			assert.closeTo(games / g.get("numGames"), 1, 1e-9);
		});
	});
};

describePlaytime((season, share) => ({
	season,
	tid: 0,
	playoffs: false,
	gp: share * g.get("numGames"),
	gs: share * g.get("numGames"),
}));
