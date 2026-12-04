import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { idb } from "../db/idb.ts";
import g from "./g.ts";
import {
	defaultAwards,
	defaultAwardsFootball,
	defaultGameAttributes,
} from "../../common/defaultGameAttributes.ts";
import {
	cbAfterAll,
	cbBeforeAll,
	get,
	makeAwards,
} from "./achievementTestHelpers.ts";
import { randInt } from "../../common/random.ts";
import { PLAYER } from "../../common/constants.ts";

beforeAll(cbBeforeAll);
afterAll(cbAfterAll);

describe("checkAchievement", () => {
	describe("moneyball*", () => {
		test("award moneyball and moneyball_2 for title with payroll <= half salary cap", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 4;
			teamSeason.expenses.salary = defaultGameAttributes.salaryCap / 2;
			await idb.cache.teamSeasons.put(teamSeason);

			let awarded = await get("moneyball").check();
			assert.strictEqual(awarded, true);

			awarded = await get("moneyball_2").check();
			assert.strictEqual(awarded, true);
		});

		test("don't award either if didn't win title", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 3;
			await idb.cache.teamSeasons.put(teamSeason);

			let awarded = await get("moneyball").check();
			assert.strictEqual(awarded, false);

			awarded = await get("moneyball_2").check();
			assert.strictEqual(awarded, false);
		});

		test("award moneyball but not moneyball_2 for title with payroll > half and <= two thirds of the salary cap", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 4;
			teamSeason.expenses.salary = 0.66 * defaultGameAttributes.salaryCap;
			await idb.cache.teamSeasons.put(teamSeason);

			let awarded = await get("moneyball").check();
			assert.strictEqual(awarded, true);

			awarded = await get("moneyball_2").check();
			assert.strictEqual(awarded, false);
		});

		test("don't award either if payroll > two thirds of the salary cap", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 4;
			teamSeason.expenses.salary = 0.67 * defaultGameAttributes.salaryCap;
			await idb.cache.teamSeasons.put(teamSeason);

			let awarded = await get("moneyball").check();
			assert.strictEqual(awarded, false);

			awarded = await get("moneyball_2").check();
			assert.strictEqual(awarded, false);
		});
	});

	describe("small_market", () => {
		test("award achievement if user's team wins title in a small market", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 4;
			teamSeason.pop = 1.5;
			await idb.cache.teamSeasons.put(teamSeason);

			const awarded = await get("small_market").check();
			assert.strictEqual(awarded, true);
		});

		test("don't award achievement if user's team is not in a small market", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 4;
			teamSeason.pop = 3;
			await idb.cache.teamSeasons.put(teamSeason);

			const awarded = await get("small_market").check();
			assert.strictEqual(awarded, false);
		});

		test("don't award achievement if user's team does not win the title", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 3;
			teamSeason.pop = 1.5;
			await idb.cache.teamSeasons.put(teamSeason);

			const awarded = await get("small_market").check();
			assert.strictEqual(awarded, false);
		});
	});

	describe("homegrown", () => {
		const draftEveryPlayerToUser = async () => {
			for (const p of await idb.cache.players.getAll()) {
				p.draft.tid = g.get("userTid");
				p.tid = g.get("userTid");
				await idb.cache.players.put(p);
			}
		};

		test("award achievement if user's team wins title with players it drafted", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 4;
			await idb.cache.teamSeasons.put(teamSeason);

			await draftEveryPlayerToUser();

			const awarded = await get("homegrown").check();
			assert.strictEqual(awarded, true);
		});

		test("don't award achievement if user's team it has another team's drafted player", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 4;
			await idb.cache.teamSeasons.put(teamSeason);
			await draftEveryPlayerToUser();

			const otherTid = 0;
			const p = (await idb.cache.players.getAll())[0];
			assert(p);
			p.draft.tid = otherTid;
			await idb.cache.players.put(p);

			const awarded = await get("homegrown").check();
			assert.strictEqual(awarded, false);
		});
	});

	describe("golden_oldies", () => {
		test("don't award achievement if user's team didn't win title", async () => {
			const teamSeason = await idb.cache.teamSeasons.indexGet(
				"teamSeasonsByTidSeason",
				[g.get("userTid"), g.get("season")],
			);
			assert(teamSeason);
			teamSeason.playoffRoundsWon = 3;
			await idb.cache.teamSeasons.put(teamSeason);

			const awarded = await get("golden_oldies").check();
			assert.strictEqual(awarded, false);
		});
	});

	describe("triple_crown", () => {
		test("award achievement if same player wins mvp, fmvp, and dpoy, on users team", async () => {
			const tid = g.get("userTid");
			const awards = makeAwards({
				season: 2013,
				awards: [
					{
						...defaultAwards.mvp,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
					{
						...defaultAwards.fmvp,
						group: {
							type: "playoffSeries",
							tids: [tid, tid + 1],
						},
						winner: [{ pid: 0, tid }],
					},
					{
						...defaultAwardsFootball.dpoy,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
				],
			});

			await idb.cache.awards.put(awards);
			const awarded = await get("triple_crown").check();
			assert.strictEqual(awarded, true);
		});

		test("don't award if different players on the same team win the three awards", async () => {
			const tid = g.get("userTid");
			const awards = makeAwards({
				season: 2013,
				awards: [
					{
						...defaultAwards.mvp,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
					{
						...defaultAwards.fmvp,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
					{
						...defaultAwardsFootball.dpoy,
						group: undefined,
						winner: [{ pid: 1, tid }],
					},
				],
			});

			await idb.cache.awards.put(awards);
			const awarded = await get("triple_crown").check();
			assert.strictEqual(awarded, false);
		});

		test("dont award if different players win from different teams", async () => {
			const tid = g.get("userTid");
			const awards = makeAwards({
				season: 2013,
				awards: [
					{
						...defaultAwards.mvp,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
					{
						...defaultAwards.fmvp,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
					{
						...defaultAwardsFootball.dpoy,
						group: undefined,
						winner: [{ pid: 1, tid: tid + 1 }],
					},
				],
			});

			await idb.cache.awards.put(awards);
			const awarded = await get("triple_crown").check();
			assert.strictEqual(awarded, false);
		});

		test("don't award if same player wins all 3, same team, but not the user's team", async () => {
			const tid = g.get("userTid") + 1;
			const awards = makeAwards({
				season: 2013,
				awards: [
					{
						...defaultAwards.mvp,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
					{
						...defaultAwards.fmvp,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
					{
						...defaultAwardsFootball.dpoy,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
				],
			});

			await idb.cache.awards.put(awards);
			const awarded = await get("triple_crown").check();
			assert.strictEqual(awarded, false);
		});

		test("don't award if same player wins but is on different teams (a nonsense scenario)", async () => {
			const tid = g.get("userTid");
			const awards = makeAwards({
				season: 2013,
				awards: [
					{
						...defaultAwards.mvp,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
					{
						...defaultAwards.fmvp,
						group: undefined,
						winner: [{ pid: 0, tid: tid + 1 }],
					},
					{
						...defaultAwardsFootball.dpoy,
						group: undefined,
						winner: [{ pid: 0, tid }],
					},
				],
			});

			await idb.cache.awards.put(awards);
			const awarded = await get("triple_crown").check();
			assert.strictEqual(awarded, false);
		});
	});
});

describe("hardware_store", () => {
	test("award achievement if user's team sweeps awards", async () => {
		const tid = g.get("userTid");

		const awards = makeAwards({
			season: 2013,
			awards: [
				defaultAwards.mvp,
				defaultAwardsFootball.opoy,
				defaultAwardsFootball.poy,
				defaultAwardsFootball.dpoy,
				defaultAwardsFootball.oroy,
				defaultAwardsFootball.droy,
				defaultAwards.fmvp,
			].map((award) => {
				return {
					...award,
					group: undefined,
					winner: [{ pid: randInt(0, 100), tid }],
				};
			}),
		});

		await idb.cache.awards.put(awards);
		const awarded = await get("hardware_store").check();
		assert.strictEqual(awarded, true);
	});

	test("don't award achievement if user's team loses an award", async () => {
		const tid = g.get("userTid");
		const otherTid = tid + 1;

		const awards = makeAwards({
			season: 2013,
			awards: [
				defaultAwards.mvp,
				defaultAwardsFootball.opoy,
				defaultAwardsFootball.poy,
				defaultAwardsFootball.dpoy,
				defaultAwardsFootball.oroy,
				defaultAwardsFootball.droy,
				defaultAwards.fmvp,
			].map((award) => {
				return {
					...award,
					group: undefined,
					winner: [
						{
							pid: randInt(0, 100),
							tid: award.shortName === "OROY" ? otherTid : tid,
						},
					],
				};
			}),
		});

		await idb.cache.awards.put(awards);
		const awarded = await get("hardware_store").check();
		assert.strictEqual(awarded, false);
	});

	test("don't award achievement if another team sweeps the awards", async () => {
		const tid = g.get("userTid") + 1;

		const awards = makeAwards({
			season: 2013,
			awards: [
				defaultAwards.mvp,
				defaultAwardsFootball.opoy,
				defaultAwardsFootball.poy,
				defaultAwardsFootball.dpoy,
				defaultAwardsFootball.oroy,
				defaultAwardsFootball.droy,
				defaultAwards.fmvp,
			].map((award) => {
				return {
					...award,
					group: undefined,
					winner: [{ pid: randInt(0, 100), tid }],
				};
			}),
		});

		await idb.cache.awards.put(awards);
		const awarded = await get("hardware_store").check();
		assert.strictEqual(awarded, false);
	});
});

describe("sleeper_pick", () => {
	test("don't award achievement if not drafted by user", async () => {
		const p = (await idb.cache.players.getAll())[0];
		assert(p);
		p.tid = g.get("userTid");
		p.draft.tid = 15;
		await idb.cache.players.put(p);

		const awarded = await get("sleeper_pick").check();
		assert.strictEqual(awarded, false);
	});

	test("don't award achievement if lottery pick", async () => {
		const p = (await idb.cache.players.getAll())[0];
		assert(p);
		p.draft.tid = g.get("userTid");
		p.draft.pick = 7;
		await idb.cache.players.put(p);

		const awarded = await get("sleeper_pick").check();
		assert.strictEqual(awarded, false);
	});

	test("don't award achievement if old pick", async () => {
		const p = (await idb.cache.players.getAll())[0];
		assert(p);
		p.draft.pick = 15;
		p.draft.year = g.get("season") - 2;
		await idb.cache.players.put(p);

		const awarded = await get("sleeper_pick").check();
		assert.strictEqual(awarded, false);
	});

	test("don't award achievement if not ROY", async () => {
		// Switch to another player
		const p = (await idb.cache.players.getAll())[1];
		assert(p);

		const awards = makeAwards({
			season: 2013,
			awards: [
				{
					...defaultAwardsFootball.oroy,
					group: undefined,
					winner: [{ pid: p.pid, tid: 15 }],
				},
			],
		});
		await idb.cache.awards.put(awards);

		p.draft.year = g.get("season") - 1;
		await idb.cache.players.put(p);

		const awarded = await get("sleeper_pick").check();
		assert.strictEqual(awarded, false);
	});

	test("don't award achievement if not on user's team", async () => {
		const p = (await idb.cache.players.getAll())[0];
		assert(p);
		p.tid = 15;
		p.draft.tid = g.get("userTid");
		p.draft.round = 1;
		p.draft.pick = 20;
		p.draft.year = g.get("season") - 1;
		await idb.cache.players.put(p);

		// ROY is pid 1 on tid 7
		const awards = makeAwards({
			season: 2013,
			awards: [
				{
					...defaultAwardsFootball.oroy,
					group: undefined,
					winner: [{ pid: p.pid, tid: p.tid }],
				},
			],
		});

		await idb.cache.awards.put(awards);

		const awarded = await get("sleeper_pick").check();
		assert.strictEqual(awarded, false);
	});
});

test("quit_on_top", async () => {
	const scenarios = [
		{
			text: "Just 1st Team -> no award",
			awards: [defaultAwards.all],
			retired: false,
			awarded: false,
		},
		{
			text: "Just retired -> no award",
			awards: [],
			retired: true,
			awarded: false,
		},
		{
			text: "1st team + retired -> award",
			awards: [defaultAwards.all],
			retired: true,
			awarded: true,
		},
	];

	for (const scenario of scenarios) {
		const p = (await idb.cache.players.getAll())[0];
		assert(p);
		if (scenario.retired) {
			p.tid = PLAYER.RETIRED;
			p.retiredYear = g.get("season");
		} else {
			p.tid = g.get("userTid");
			p.retiredYear = Infinity;
		}
		await idb.cache.players.put(p);

		const awards = makeAwards({
			season: 2013,
			awards: scenario.awards.map((award) => {
				return {
					...award,
					group: undefined,
					winner: [[{ pid: 0, tid: g.get("userTid") }]],
				};
			}),
		});

		await idb.cache.awards.put(awards);

		const awarded = await get("quit_on_top").check();
		assert.strictEqual(awarded, scenario.awarded, scenario.text);
	}
});

test("golden_boy", async () => {
	const scenarios = [
		{
			text: "Just 2nd Team -> no award",
			awards: [defaultAwards.all],
			team: 2,
			rookie: false,
			awarded: false,
			awarded2: false,
		},
		{
			text: "Just rookie -> no award",
			awards: [],
			team: 2,
			rookie: true,
			awarded: false,
			awarded2: false,
		},
		{
			text: "2nd team + rookie -> golden_boy",
			awards: [defaultAwards.all],
			team: 2,
			rookie: true,
			awarded: true,
			awarded2: false,
		},
		{
			text: "1nd team + rookie -> golden_boy + golden_boy_2",
			awards: [defaultAwards.all],
			team: 1,
			rookie: true,
			awarded: true,
			awarded2: true,
		},
	];

	for (const scenario of scenarios) {
		const p = (await idb.cache.players.getAll())[0];
		assert(p);
		if (scenario.rookie) {
			p.draft.year = g.get("season") - 1;
		} else {
			p.draft.year = g.get("season") - 2;
		}
		await idb.cache.players.put(p);

		const awards = makeAwards({
			season: 2013,
			awards: scenario.awards.map((award) => {
				const team = [{ pid: 0, tid: g.get("userTid") }];
				return {
					...award,
					group: undefined,
					winner: scenario.team === 1 ? [team] : [[], team],
				};
			}),
		});

		await idb.cache.awards.put(awards);

		const awarded = await get("golden_boy").check();
		assert.strictEqual(awarded, scenario.awarded, scenario.text);

		const awarded2 = await get("golden_boy_2").check();
		assert.strictEqual(awarded2, scenario.awarded2, scenario.text);
	}
});

describe("team_effort", () => {
	beforeAll(async () => {
		const teamSeason = await idb.cache.teamSeasons.indexGet(
			"teamSeasonsByTidSeason",
			[g.get("userTid"), g.get("season")],
		);
		assert(teamSeason);
		teamSeason.playoffRoundsWon = g.get("numGamesPlayoffSeries").length;
		await idb.cache.teamSeasons.put(teamSeason);
	});

	test("User's player not on team -> awarded", async () => {
		const awards = makeAwards({
			season: 2013,
			awards: [
				{
					...defaultAwards.all,
					group: undefined,
					winner: [
						[{ pid: 0, tid: g.get("userTid") + 1 }],
						[{ pid: 0, tid: g.get("userTid") + 1 }],
						[{ pid: 0, tid: g.get("userTid") + 1 }],
					],
				},
			],
		});

		await idb.cache.awards.put(awards);

		const awarded = await get("team_effort").check();
		assert.strictEqual(awarded, true);
	});
});

describe("Edited awards", () => {
	test("name changed -> still valid", async () => {
		const tid = g.get("userTid");

		const awards = makeAwards({
			season: 2013,
			awards: [
				{
					...defaultAwards.mvp,
					name: "Whatever",
				},
				defaultAwardsFootball.opoy,
				defaultAwardsFootball.poy,
				defaultAwardsFootball.dpoy,
				defaultAwardsFootball.oroy,
				defaultAwardsFootball.droy,
				defaultAwards.fmvp,
			].map((award) => {
				return {
					...award,
					group: undefined,
					winner: [{ pid: 0, tid }],
				};
			}),
		});

		await idb.cache.awards.put(awards);
		const awarded = await get("hardware_store").check();
		assert.strictEqual(awarded, true);
	});

	test("formula changed -> invalid", async () => {
		const tid = g.get("userTid");

		const awards = makeAwards({
			season: 2013,
			awards: [
				{
					...defaultAwards.mvp,
					formula: "ewa",
				},
				defaultAwardsFootball.opoy,
				defaultAwardsFootball.poy,
				defaultAwardsFootball.dpoy,
				defaultAwardsFootball.oroy,
				defaultAwardsFootball.droy,
				defaultAwards.fmvp,
			].map((award) => {
				return {
					...award,
					group: undefined,
					winner: [{ pid: 0, tid }],
				};
			}),
		});

		await idb.cache.awards.put(awards);
		const awarded = await get("hardware_store").check();
		assert.strictEqual(awarded, false);
	});

	test("formulaByPos changed -> invalid", async () => {
		const tid = g.get("userTid");

		const awards = makeAwards({
			season: 2013,
			awards: [
				{
					...defaultAwards.mvp,
					formulaByPos: {
						PG: "ewa",
					},
				},
				defaultAwardsFootball.opoy,
				defaultAwardsFootball.poy,
				defaultAwardsFootball.dpoy,
				defaultAwardsFootball.oroy,
				defaultAwardsFootball.droy,
				defaultAwards.fmvp,
			].map((award) => {
				return {
					...award,
					group: undefined,
					winner: [{ pid: 0, tid }],
				};
			}),
		});

		await idb.cache.awards.put(awards);
		const awarded = await get("hardware_store").check();
		assert.strictEqual(awarded, false);
	});

	test("numTeams changed -> invalid", async () => {
		const tid = g.get("userTid");

		const awards = makeAwards({
			season: 2013,
			awards: [
				defaultAwards.mvp,
				defaultAwardsFootball.opoy,
				defaultAwardsFootball.poy,
				defaultAwardsFootball.dpoy,
				defaultAwardsFootball.oroy,
				defaultAwardsFootball.droy,
				defaultAwards.fmvp,
			].map((award) => {
				return {
					...award,
					group: undefined,
					winner: [{ pid: 0, tid }],
				};
			}),
		});
		const mvp = awards.awards[0];
		assert(mvp);
		mvp.numTeams = 1;
		mvp.winner = [mvp.winner as any];

		await idb.cache.awards.put(awards);
		const awarded = await get("hardware_store").check();
		assert.strictEqual(awarded, false);
	});
});
