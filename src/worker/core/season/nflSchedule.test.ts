import { assert, beforeAll, describe, test } from "vitest";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { genSchedule } from "./newSchedule.ts";
import addDaysToSchedule from "./addDaysToSchedule.ts";
import { getNflSchedule, type NflScheduleTeam } from "./nflSchedule.ts";
import { isAllStarGame, isTradeDeadline } from "@fne/football";

const FIRST_SEASON = 2016;
const NUM_SEASONS = 12;
const NUM_TEAMS = 32;
const NUM_GAMES = 17;
const TEAMS_PER_DIV = 4;
const NUM_WEEKS = 18;

const seasons = Array.from({ length: NUM_SEASONS }, (_, i) => FIRST_SEASON + i);

// Not starting at tid 0, because disabled teams leave gaps
const TID_OFFSET = 2;

let baseTeams: NflScheduleTeam[];

// A different place in the division every year, so same-place games are not always the same teams
const withRanks = (season: number): NflScheduleTeam[] =>
	baseTeams.map((t) => ({
		...t,
		lastDivRank: (t.tid + season) % TEAMS_PER_DIV,
	}));

const teamsByTid = () => new Map(baseTeams.map((t) => [t.tid, t]));

const genMatchups = (season: number, teams: NflScheduleTeam[]) => {
	g.setWithoutSavingToDB("season", season);
	const matchups = getNflSchedule(teams);
	assert.isDefined(matchups);
	return matchups!;
};

type Opponent = { tid: number; home: boolean };

const opponentsByTid = (matchups: [number, number][]) => {
	const byTid = new Map<number, Opponent[]>();
	for (const [home, away] of matchups) {
		byTid.set(home, [...(byTid.get(home) ?? []), { tid: away, home: true }]);
		byTid.set(away, [...(byTid.get(away) ?? []), { tid: home, home: false }]);
	}
	return byTid;
};

const distinct = (values: number[]) => [...new Set(values)];

type Categories = {
	div: Opponent[];
	conf: Opponent[];
	other: Opponent[];
};

const categorize = (
	tid: number,
	opponents: Opponent[],
	teams: Map<number, NflScheduleTeam>,
): Categories => {
	const me = teams.get(tid)!;
	const find = (t: Opponent) => teams.get(t.tid)!;
	return {
		div: opponents.filter(
			(o) => find(o).seasonAttrs.did === me.seasonAttrs.did,
		),
		conf: opponents.filter(
			(o) =>
				find(o).seasonAttrs.cid === me.seasonAttrs.cid &&
				find(o).seasonAttrs.did !== me.seasonAttrs.did,
		),
		other: opponents.filter(
			(o) => find(o).seasonAttrs.cid !== me.seasonAttrs.cid,
		),
	};
};

const didsOf = (opponents: Opponent[], teams: Map<number, NflScheduleTeam>) =>
	opponents.map((o) => teams.get(o.tid)!.seasonAttrs.did);

const countHome = (opponents: Opponent[]) =>
	opponents.filter((o) => o.home).length;

beforeAll(() => {
	resetG();
	baseTeams = helpers.getTeamsDefault().map((t) => ({
		tid: t.tid + TID_OFFSET,
		seasonAttrs: { cid: t.cid, did: t.did },
	}));
});

describe("default teams", () => {
	test("are the 32 NFL teams in 2 conferences of 4 divisions of 4", () => {
		assert.strictEqual(baseTeams.length, NUM_TEAMS);
		assert.strictEqual(
			distinct(baseTeams.map((t) => t.seasonAttrs.cid)).length,
			2,
		);
		assert.strictEqual(
			distinct(baseTeams.map((t) => t.seasonAttrs.did)).length,
			8,
		);
	});
});

describe("NFL schedule formula", () => {
	test("plays 272 games, 17 per team, with every pairing home for exactly one side", () => {
		for (const season of seasons) {
			const matchups = genMatchups(season, withRanks(season));
			assert.strictEqual(matchups.length, (NUM_TEAMS * NUM_GAMES) / 2);

			for (const [tid, opponents] of opponentsByTid(matchups)) {
				assert.strictEqual(opponents.length, NUM_GAMES, `tid ${tid}`);
				for (const opp of distinct(opponents.map((o) => o.tid))) {
					const games = opponents.filter((o) => o.tid === opp);
					assert.isAtMost(games.length, 2);
					if (games.length === 2) {
						assert.strictEqual(countHome(games), 1);
					}
				}
			}
		}
	});

	test("gives every team 6 division, 6 in-conference and 5 other-conference games", () => {
		const teams = teamsByTid();
		for (const season of seasons) {
			const matchups = genMatchups(season, withRanks(season));
			for (const [tid, opponents] of opponentsByTid(matchups)) {
				const { div, conf, other } = categorize(tid, opponents, teams);
				assert.strictEqual(div.length, 6, `season ${season} tid ${tid}`);
				assert.strictEqual(distinct(div.map((o) => o.tid)).length, 3);
				assert.strictEqual(countHome(div), 3);
				assert.strictEqual(conf.length, 6);
				assert.strictEqual(other.length, 5);
			}
		}
	});

	test("plays all 4 teams of one other division in the conference and one place-matched team from each of the other two", () => {
		const teams = teamsByTid();
		for (const season of seasons) {
			const ranked = withRanks(season);
			const rankByTid = new Map(ranked.map((t) => [t.tid, t.lastDivRank]));
			const matchups = genMatchups(season, ranked);

			for (const [tid, opponents] of opponentsByTid(matchups)) {
				const { conf } = categorize(tid, opponents, teams);
				const countByDid = new Map<number, number>();
				for (const did of didsOf(conf, teams)) {
					countByDid.set(did, (countByDid.get(did) ?? 0) + 1);
				}

				const counts = [...countByDid.values()].sort();
				assert.deepStrictEqual(
					counts,
					[1, 1, 4],
					`season ${season} tid ${tid}`,
				);

				const samePlace = conf.filter(
					(o) => countByDid.get(teams.get(o.tid)!.seasonAttrs.did) === 1,
				);
				for (const o of samePlace) {
					assert.strictEqual(rankByTid.get(o.tid), rankByTid.get(tid));
				}
				assert.strictEqual(countHome(conf), 3);
			}
		}
	});

	test("plays all 4 teams of one other-conference division and one place-matched team from another", () => {
		const teams = teamsByTid();
		for (const season of seasons) {
			const ranked = withRanks(season);
			const rankByTid = new Map(ranked.map((t) => [t.tid, t.lastDivRank]));
			const matchups = genMatchups(season, ranked);

			for (const [tid, opponents] of opponentsByTid(matchups)) {
				const { other } = categorize(tid, opponents, teams);
				const countByDid = new Map<number, number>();
				for (const did of didsOf(other, teams)) {
					countByDid.set(did, (countByDid.get(did) ?? 0) + 1);
				}

				assert.deepStrictEqual(
					[...countByDid.values()].sort(),
					[1, 4],
					`season ${season} tid ${tid}`,
				);

				const seventeenth = other.find(
					(o) => countByDid.get(teams.get(o.tid)!.seasonAttrs.did) === 1,
				)!;
				assert.strictEqual(rankByTid.get(seventeenth.tid), rankByTid.get(tid));
			}
		}
	});

	test("rotates through every in-conference division in 3 years and every other-conference division in 4", () => {
		const teams = teamsByTid();
		const tid = baseTeams[0]!.tid;
		const confRotation = new Set<number>();
		const otherRotation = new Set<number>();

		for (const season of seasons) {
			const matchups = genMatchups(season, withRanks(season));
			const { conf, other } = categorize(
				tid,
				opponentsByTid(matchups).get(tid)!,
				teams,
			);
			const fullDid = (opponents: Opponent[]) => {
				const dids = didsOf(opponents, teams);
				return distinct(dids).find(
					(d) => dids.filter((x) => x === d).length === 4,
				)!;
			};

			if (season < FIRST_SEASON + 3) {
				confRotation.add(fullDid(conf));
			}
			if (season < FIRST_SEASON + 4) {
				otherRotation.add(fullDid(other));
			}
		}

		assert.strictEqual(confRotation.size, 3);
		assert.strictEqual(otherRotation.size, 4);
	});

	test("gives each team 8 or 9 home games, with one conference getting 9 and switching every year", () => {
		const teams = teamsByTid();
		const cids = distinct(baseTeams.map((t) => t.seasonAttrs.cid)).sort();
		let previousNineHomeCid: number | undefined;

		for (const season of seasons) {
			const matchups = genMatchups(season, withRanks(season));
			const nineHomeCids = new Set<number>();

			for (const [tid, opponents] of opponentsByTid(matchups)) {
				const home = countHome(opponents);
				assert.include([8, 9], home, `season ${season} tid ${tid}`);
				if (home === 9) {
					nineHomeCids.add(teams.get(tid)!.seasonAttrs.cid);
				}
			}

			assert.strictEqual(nineHomeCids.size, 1, `season ${season}`);
			const [nineHomeCid] = [...nineHomeCids];
			assert.include(cids, nineHomeCid);
			assert.notStrictEqual(nineHomeCid, previousNineHomeCid);
			previousNineHomeCid = nineHomeCid;
		}
	});

	test("without last season's standings, falls back to tid order and still follows the formula", () => {
		const teams = teamsByTid();
		for (const season of seasons) {
			const matchups = genMatchups(season, baseTeams);
			for (const [tid, opponents] of opponentsByTid(matchups)) {
				const { div, conf, other } = categorize(tid, opponents, teams);
				assert.deepStrictEqual(
					[div.length, conf.length, other.length],
					[6, 6, 5],
				);
			}
		}
	});
});

describe("getNflSchedule fallbacks", () => {
	test("returns undefined unless the league has exactly 32 teams in 2x4x4", () => {
		g.setWithoutSavingToDB("season", FIRST_SEASON);
		assert.isUndefined(getNflSchedule(baseTeams.slice(1)));

		const lopsided = baseTeams.map((t, i) =>
			i === 0 ? { ...t, seasonAttrs: { cid: t.seasonAttrs.cid, did: 7 } } : t,
		);
		assert.isUndefined(getNflSchedule(lopsided));
	});

	test("returns undefined when numGames is not 17", () => {
		g.setWithoutSavingToDB("numGames", 16);
		assert.isUndefined(getNflSchedule(baseTeams));
		g.setWithoutSavingToDB("numGames", NUM_GAMES);
		assert.isDefined(getNflSchedule(baseTeams));
	});
});

describe("genSchedule", () => {
	test("uses the NFL formula for the default league and adds the special games", () => {
		g.setWithoutSavingToDB("season", FIRST_SEASON);
		const { tids, warning } = genSchedule(withRanks(FIRST_SEASON));
		assert.isUndefined(warning);

		const games = tids.filter(
			([home, away]) =>
				!isAllStarGame(home, away) && !isTradeDeadline(home, away),
		);
		assert.strictEqual(games.length, (NUM_TEAMS * NUM_GAMES) / 2);
	});

	test("plays 18 weeks with one bye for every team, plus one whole day for each special game", () => {
		for (const season of seasons) {
			g.setWithoutSavingToDB("season", season);
			const { tids } = genSchedule(withRanks(season));
			const schedule = addDaysToSchedule(
				tids.map(([homeTid, awayTid]) => ({ homeTid, awayTid })),
			);

			const daysByTid = new Map<number, Set<number>>();
			for (const { awayTid, day, homeTid } of schedule) {
				for (const tid of [homeTid, awayTid]) {
					daysByTid.set(tid, (daysByTid.get(tid) ?? new Set()).add(day));
				}
			}

			const numSpecialDays = tids.filter(
				([home, away]) =>
					isAllStarGame(home, away) || isTradeDeadline(home, away),
			).length;
			const numDays = Math.max(...schedule.map((game) => game.day));
			assert.strictEqual(
				numDays,
				NUM_WEEKS + numSpecialDays,
				`season ${season}`,
			);
			for (const tid of baseTeams.map((t) => t.tid)) {
				assert.strictEqual(daysByTid.get(tid)!.size, NUM_GAMES, `tid ${tid}`);
			}
		}
	});
});
