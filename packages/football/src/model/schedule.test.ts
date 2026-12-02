import { assert, describe, test } from "vitest";
import {
	buildScheduleSummary,
	isGame,
	teamFormOf,
	type CompletedInput,
	type PredictionSettings,
	type UpcomingInput,
} from "./schedule.ts";
import { TRADE_DEADLINE_TIDS } from "./specialGames.ts";

const TID = 0;
const SEASON = 2026;

const settings: PredictionSettings = {
	homeCourtAdvantage: 1,
	neutralSite: "never",
	numPeriods: 4,
	quarterLength: 15,
	inPlayoffs: false,
};

let nextGid = 0;

const played = (
	pts: number,
	oppPts: number,
	{ home = true, playoffs = false } = {},
): CompletedInput => {
	const self = { tid: TID, pts, ovr: 50 };
	const opp = { tid: 1, pts: oppPts, ovr: 50, won: 3, lost: 1 };
	return {
		gid: nextGid++,
		season: SEASON,
		playoffs,
		teams: home ? [self, opp] : [opp, self],
	};
};

const ahead = (selfOvr: number, oppOvr: number, home = true): UpcomingInput => {
	const self = { tid: TID, ovr: selfOvr, won: 0, lost: 0 };
	const opp = { tid: 2, ovr: oppOvr, won: 0, lost: 0 };
	return { gid: nextGid++, teams: home ? [self, opp] : [opp, self] };
};

const deadline = (): UpcomingInput => ({
	gid: nextGid++,
	teams: [{ tid: TRADE_DEADLINE_TIDS[0] }, { tid: TRADE_DEADLINE_TIDS[1] }],
});

// Completed games arrive newest first, like getProcessedGames returns them
const summarize = (
	oldestFirst: CompletedInput[],
	upcoming: UpcomingInput[] = [],
) =>
	buildScheduleSummary({
		tid: TID,
		season: SEASON,
		completed: oldestFirst.toReversed(),
		upcoming,
		settings,
	});

describe("buildScheduleSummary", () => {
	test("record, points and margins come from regular season games only", () => {
		const summary = summarize([
			played(24, 16),
			played(13, 20, { home: false }),
			played(20, 20),
			played(30, 10, { playoffs: true }),
		]);
		assert.deepStrictEqual(summary.record, { won: 1, lost: 1, tied: 1 });
		assert.strictEqual(summary.pointsFor, 57);
		assert.strictEqual(summary.pointsAgainst, 56);
		assert.closeTo(summary.averageMargin!, 1 / 3, 1e-9);
	});

	test("weeks number regular season games in order and skip events and playoffs", () => {
		const summary = summarize(
			[played(1, 0), played(0, 1)],
			[ahead(50, 50), deadline(), ahead(50, 50)],
		);
		const weeks = summary.rows.filter(isGame).map((g) => g.week);
		assert.deepStrictEqual(weeks, [1, 2, 3, 4]);
		assert.strictEqual(summary.rows[3]!.kind, "tradeDeadline");
		assert.strictEqual(summary.currentWeek, 3);
		assert.strictEqual(summary.totalWeeks, 4);
	});

	test("last five and streak read the most recent games", () => {
		const results = [
			[1, 0],
			[1, 0],
			[0, 1],
			[1, 0],
			[0, 1],
			[0, 1],
		] as const;
		const summary = summarize(results.map(([a, b]) => played(a, b)));
		assert.deepStrictEqual(summary.lastFive, ["W", "L", "W", "L", "L"]);
		assert.deepStrictEqual(summary.streak, { outcome: "L", length: 2 });
	});

	test("one-score games are decided by eight points or fewer", () => {
		const summary = summarize([played(28, 20), played(20, 29), played(7, 14)]);
		assert.deepStrictEqual(summary.oneScore, { won: 1, lost: 1, tied: 0 });
	});

	test("an even matchup favors the home team and the line is negative for the favorite", () => {
		const summary = summarize([], [ahead(50, 50, true), ahead(50, 50, false)]);
		const [home, away] = summary.rows.filter(isGame);
		assert.isAbove(home!.winProb!, 0.5);
		assert.isBelow(home!.line!, 0);
		assert.closeTo(home!.winProb! + away!.winProb!, 1, 1e-9);
		assert.closeTo(home!.line!, -away!.line!, 1e-9);
	});

	test("expected wins sum the remaining win probabilities", () => {
		const summary = summarize([], [ahead(60, 40), ahead(40, 60, false)]);
		const probs = summary.rows.filter(isGame).map((g) => g.winProb!);
		assert.closeTo(summary.expectedWins!, probs[0]! + probs[1]!, 1e-9);
		assert.deepStrictEqual(summary.remaining, { total: 2, home: 1, away: 1 });
	});

	test("an empty season has no streak, margin or projection", () => {
		const summary = summarize([]);
		assert.isUndefined(summary.streak);
		assert.isUndefined(summary.averageMargin);
		assert.isUndefined(summary.expectedWins);
		assert.isUndefined(summary.currentWeek);
	});
});

describe("teamFormOf", () => {
	test("averages scoring per game and reads the last five oldest first", () => {
		const form = teamFormOf({
			gp: 8,
			pts: 160,
			oppPts: 200,
			lastTen: [1, 0, 0, -1, 1, 0, 1, 1],
		});
		assert.strictEqual(form.ptsPerGame, 20);
		assert.strictEqual(form.oppPtsPerGame, 25);
		assert.deepStrictEqual(form.lastFive, ["W", "T", "L", "L", "W"]);
	});

	test("has no averages before the first game", () => {
		const form = teamFormOf({ gp: 0, pts: 0, oppPts: 0, lastTen: [] });
		assert.strictEqual(form.ptsPerGame, undefined);
		assert.strictEqual(form.oppPtsPerGame, undefined);
		assert.deepStrictEqual(form.lastFive, []);
	});
});
