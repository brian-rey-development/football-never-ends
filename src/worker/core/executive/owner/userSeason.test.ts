import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import type { OwnerExecutive } from "../../../../common/executiveTypes.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import { makeOwner } from "../../../../test/gmFixtures.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { PLAYER } from "../../../../common/constants.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { genMessage } from "../../phase/genMessage.ts";
import { bumpExecutiveVersion } from "../kernel/executiveWrites.ts";
import { setTraitMode } from "../kernel/traitMode.ts";
import { resetExecutiveState } from "../hooks/resetExecutiveState.ts";
import { createFootballLeague } from "../testing/footballLeagueFixture.ts";
import {
	MOOD_RETAIN,
	carryMood,
	FOOTBALL_MOOD_CAP,
	seasonMoodDelta,
} from "./moodDeltas.ts";
import { fireThreshold } from "./patience.ts";
import { youngStartsOf } from "./seasonFacts.ts";
import {
	judgeLeagueObjectives,
	seasonResultFor,
	setUserObjectives,
} from "./userSeason.ts";
import updateOwnerMood from "../../season/updateOwnerMood.ts";
import getPayroll from "../../team/getPayroll.ts";

const OWNER_EID = 900_001;
const FAR_FROM_FIRING = 10;
const OVER_CEILING = 1000;
const MOOD_JUST_PAST_NEUTRAL_LIMIT = {
	wins: -0.4,
	playoffs: -0.4,
	money: -0.3,
};
const NO_DELTAS = { wins: 0, playoffs: 0, money: 0 };

const ownerWith = (traits: Partial<OwnerExecutive["traits"]>) => {
	const owner = makeOwner(OWNER_EID, g.get("userTid"));
	return { ...owner, traits: { ...owner.traits, ...traits } };
};

const installOwner = async (owner: OwnerExecutive) => {
	for (const person of await idb.cache.executives.getAll()) {
		const open = person.tenures.some((t) => t.end === undefined);
		if (
			person.role === "owner" &&
			open &&
			person.tenures[0]!.tid === owner.tenures[0]!.tid
		) {
			await idb.cache.executives.delete(person.eid);
		}
	}
	await idb.cache.executives.put(owner);
	bumpExecutiveVersion();
	resetExecutiveState();
};

const teamSeason = async (): Promise<TeamSeason> =>
	(await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		g.get("userTid"),
		g.get("season"),
	]))!;

const seasonRows = async () => {
	const teams = await idb.cache.teams.getAll();
	const rows = await Promise.all(
		teams.map((t) =>
			idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
				t.tid,
				g.get("season"),
			]),
		),
	);
	return rows.filter((row): row is TeamSeason => row !== undefined);
};

type Result = Pick<
	TeamSeason,
	| "won"
	| "lost"
	| "playoffRoundsWon"
	| "revenues"
	| "expenses"
	| "payrollEndOfSeason"
>;

const freshResults = new Map<number, Result>();

const rememberResults = async () => {
	for (const row of await seasonRows()) {
		const { won, lost, playoffRoundsWon, revenues, expenses } = row;
		freshResults.set(
			row.rid,
			structuredClone({
				won,
				lost,
				playoffRoundsWon,
				revenues,
				expenses,
				payrollEndOfSeason: row.payrollEndOfSeason,
			}),
		);
	}
};

// A test that plays the user's season by hand leaves its record and money on the row, which the next test would judge
const clearObjectives = async () => {
	for (const row of await seasonRows()) {
		Object.assign(row, structuredClone(freshResults.get(row.rid)));
		delete row.ownerObjectives;
		delete row.ownerPlanTerm;
		delete row.ownerPlan;
		delete row.ownerMood;
		await idb.cache.teamSeasons.put(row);
	}
};

beforeAll(async () => {
	await createFootballLeague();
	g.setWithoutSavingToDB("gracePeriodEnd", g.get("season"));
	await rememberResults();
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

beforeEach(async () => {
	g.setWithoutSavingToDB("gameOver", false);
	setTraitMode("drawn");
	await clearObjectives();
	await idb.cache.messages.clear();
	await installOwner(
		ownerWith({ ambition: 0.8, frugality: 0.8, patience: 0.8 }),
	);
});

const withLastSeasonRow = async (
	fields: Partial<TeamSeason>,
	run: () => Promise<void>,
) => {
	const { rid: _rid, ...current } = await teamSeason();
	const lastSeason = g.get("season") - 1;
	const added = await idb.cache.teamSeasons.add({
		...current,
		ownerObjectives: undefined,
		ownerPlanTerm: undefined,
		ownerPlan: undefined,
		...fields,
		season: lastSeason,
	});
	try {
		await run();
	} finally {
		await idb.cache.teamSeasons.delete(added);
	}
};

const objectiveOf = (row: TeamSeason, kind: string) =>
	row.ownerObjectives!.find((o) => o.kind === kind);

const userRoster = () =>
	idb.cache.players.indexGetAll("playersByTid", g.get("userTid"));

describe("the league's owners", () => {
	test("every team with an owner sets objectives at the start of the season", async () => {
		await setUserObjectives();
		const rows = await seasonRows();
		assert.isAbove(rows.length, 1);
		assert.isTrue(rows.every((row) => (row.ownerObjectives?.length ?? 0) >= 1));
		assert.isTrue(rows.every((row) => row.ownerObjectives!.length <= 4));
	});

	test("judging the league marks every other team's objectives and leaves the user's to the mood", async () => {
		await setUserObjectives();
		await judgeLeagueObjectives();
		const rows = await seasonRows();
		for (const row of rows) {
			const judged = row.ownerObjectives!.every((o) => o.met !== undefined);
			assert.strictEqual(judged, row.tid !== g.get("userTid"));
		}
	});

	test("a neutral league sets and judges none", async () => {
		setTraitMode("neutral");
		await setUserObjectives();
		await judgeLeagueObjectives();
		assert.isTrue(
			(await seasonRows()).every((row) => row.ownerObjectives === undefined),
		);
	});
});

describe("the user's owner", () => {
	test("sets one to four objectives at the start of the season", async () => {
		await setUserObjectives();
		const objectives = (await teamSeason()).ownerObjectives!;
		assert.isAtLeast(objectives.length, 1);
		assert.isAtMost(objectives.length, 4);
		const kinds = objectives.map((o) => o.kind);
		assert.include(kinds, "wins");
		assert.include(kinds, "payroll");
		assert.include(kinds, "youngStarts");
		assert.isTrue(objectives.every((o) => o.met === undefined));
	});

	test("a payroll ceiling clears the payroll the team carries", async () => {
		await setUserObjectives();
		const ceiling = objectiveOf(await teamSeason(), "payroll")!;
		const payroll = await getPayroll(g.get("userTid"));
		assert.isAtLeast(
			(ceiling as { target: number }).target - payroll,
			g.get("salaryCap") * 0.02,
		);
	});

	test("a league without a budget has no payroll ceiling", async () => {
		g.setWithoutSavingToDB("budget", false);
		try {
			await setUserObjectives();
			const kinds = (await teamSeason()).ownerObjectives!.map((o) => o.kind);
			assert.notInclude(kinds, "payroll");
		} finally {
			g.setWithoutSavingToDB("budget", true);
		}
	});

	test("judges them after the season and moves the mood by what each was about", async () => {
		await setUserObjectives();
		const row = await teamSeason();
		const wins = objectiveOf(row, "wins")! as { target: number };
		const payroll = objectiveOf(row, "payroll")! as { target: number };
		row.won = wins.target;
		row.lost = g.get("numGames") - wins.target;
		row.playoffRoundsWon = -1;
		row.payrollEndOfSeason = payroll.target + OVER_CEILING;
		await idb.cache.teamSeasons.put(row);

		const result = (await updateOwnerMood())!;
		const judged = (await teamSeason()).ownerObjectives!;
		assert.isTrue(judged.find((o) => o.kind === "wins")!.met);
		assert.isFalse(judged.find((o) => o.kind === "payroll")!.met);
		const expected = seasonMoodDelta({
			won: wins.target,
			numGames: g.get("numGames"),
			playoffRoundsWon: -1,
			numPlayoffRounds: g.get("numGamesPlayoffSeries", "current").length,
			profit: 0,
			salaryCap: g.get("salaryCap"),
			budget: g.get("budget"),
			objectives: judged,
			owner: ownerWith({ ambition: 0.8, frugality: 0.8, patience: 0.8 }).traits,
		});
		assert.closeTo(result.deltas.wins, expected.wins, 1e-9);
		assert.closeTo(result.deltas.playoffs, expected.playoffs, 1e-9);
		assert.closeTo(result.deltas.money, expected.money, 1e-9);
	});

	test("each judged objective keeps the season's figure beside its target", async () => {
		await setUserObjectives();
		const row = await teamSeason();
		row.won = 11;
		row.lost = g.get("numGames") - 11;
		row.playoffRoundsWon = 1;
		await idb.cache.teamSeasons.put(row);
		await updateOwnerMood();
		const judged = (await teamSeason()).ownerObjectives!;
		const wins = judged.find((o) => o.kind === "wins")!;
		assert.strictEqual("actual" in wins ? wins.actual : undefined, 11);
		const rounds = judged.find((o) => o.kind === "playoffRounds");
		if (rounds && "actual" in rounds) {
			assert.strictEqual(rounds.actual, 1);
		}
	});

	test("the mood forgets a share of the old seasons before adding the new one", async () => {
		const row = await teamSeason();
		const start = { wins: -0.4, playoffs: 0.2, money: -0.1 };
		row.ownerMood = { ...start };
		await idb.cache.teamSeasons.put(row);
		const result = (await updateOwnerMood())!;
		const expected = carryMood(
			start,
			result.deltas,
			MOOD_RETAIN,
			FOOTBALL_MOOD_CAP,
		);
		const stored = (await teamSeason()).ownerMood!;
		assert.closeTo(stored.wins, expected.mood.wins, 1e-9);
		assert.closeTo(stored.playoffs, expected.mood.playoffs, 1e-9);
		assert.closeTo(stored.money, expected.mood.money, 1e-9);
		assert.closeTo(
			stored.wins,
			start.wins * MOOD_RETAIN + result.deltas.wins,
			1e-9,
		);
	});

	test("an agreed rebuild asks for fewer wins and no playoff spot", async () => {
		await setUserObjectives();
		const usual = objectiveOf(await teamSeason(), "wins")! as {
			target: number;
		};
		const row = await teamSeason();
		row.ownerPlanTerm = {
			direction: "rebuild",
			from: g.get("season"),
			through: g.get("season") + 1,
		};
		await idb.cache.teamSeasons.put(row);
		await setUserObjectives();
		const rebuilt = await teamSeason();
		assert.isBelow(
			(objectiveOf(rebuilt, "wins")! as { target: number }).target,
			usual.target,
		);
		assert.isUndefined(objectiveOf(rebuilt, "playoffRounds"));
	});

	test("the season after a rebuild's last season always asks for a playoff spot", async () => {
		const season = g.get("season");
		await withLastSeasonRow(
			{
				ownerPlanTerm: {
					direction: "rebuild",
					from: season - 2,
					through: season - 1,
				},
			},
			async () => {
				await setUserObjectives();
				const spot = objectiveOf(await teamSeason(), "playoffRounds");
				assert.deepInclude(spot, { afterRebuild: true });
			},
		);
	});

	test("a missed postseason during a rebuild costs the mood nothing", async () => {
		const row = await teamSeason();
		row.ownerPlanTerm = {
			direction: "rebuild",
			from: g.get("season"),
			through: g.get("season") + 1,
		};
		await idb.cache.teamSeasons.put(row);
		await setUserObjectives();
		const after = await teamSeason();
		after.won = 5;
		after.lost = g.get("numGames") - 5;
		after.playoffRoundsWon = -1;
		await idb.cache.teamSeasons.put(after);
		const result = (await updateOwnerMood())!;
		assert.strictEqual(result.deltas.playoffs, 0);
	});

	test("the rising bar follows a season in which every objective was met", async () => {
		await setUserObjectives();
		const wins = async () =>
			(objectiveOf(await teamSeason(), "wins")! as { target: number }).target;
		const before = await wins();
		await withLastSeasonRow(
			{ ownerObjectives: [{ kind: "wins", target: 5, met: true }] },
			async () => {
				await setUserObjectives();
				assert.strictEqual(await wins(), before + 1);
			},
		);
	});

	test("a young player's starts count, an older one's do not, and a player who left drops out", async () => {
		const season = g.get("season");
		const tid = g.get("userTid");
		const [young, old] = await userRoster();
		const startRow = (p: NonNullable<typeof young>) => {
			const found = p.stats.findLast(
				(row) => row.tid === tid && row.season === season && !row.playoffs,
			);
			if (found) {
				return found;
			}
			const added = {
				tid,
				season,
				playoffs: false,
				gs: 0,
			} as (typeof p.stats)[number];
			p.stats.push(added);
			return added;
		};
		young!.born.year = season - 22;
		old!.born.year = season - 30;
		startRow(young!).gs = 0;
		startRow(old!).gs = 0;
		await idb.cache.players.put(young!);
		await idb.cache.players.put(old!);
		const base = await youngStartsOf(tid, season);
		startRow(young!).gs = 9;
		startRow(old!).gs = 15;
		await idb.cache.players.put(young!);
		await idb.cache.players.put(old!);
		assert.strictEqual(await youngStartsOf(tid, season), base + 9);
		assert.strictEqual(
			(await seasonResultFor(tid, season))!.youngStarts,
			base + 9,
		);
		young!.tid = PLAYER.FREE_AGENT;
		await idb.cache.players.put(young!);
		assert.strictEqual(await youngStartsOf(tid, season), base);
		young!.tid = tid;
		await idb.cache.players.put(young!);
	});

	test("an involved owner names the longest serving player and judges whether he is still there", async () => {
		await installOwner(
			ownerWith({
				involvement: 0.9,
				ambition: 0.5,
				patience: 0.3,
				frugality: 0.3,
			}),
		);
		await setUserObjectives();
		const favorite = objectiveOf(await teamSeason(), "keepPlayer") as
			| { kind: "keepPlayer"; pid: number; name: string; met?: boolean }
			| undefined;
		assert.isDefined(favorite);
		const player = (await idb.cache.players.get(favorite!.pid))!;
		assert.strictEqual(player.tid, g.get("userTid"));
		assert.strictEqual(
			favorite!.name,
			`${player.firstName} ${player.lastName}`,
		);
		assert.isAtMost(g.get("season") - player.born.year, 32);

		player.tid = PLAYER.FREE_AGENT;
		await idb.cache.players.put(player);
		await updateOwnerMood();
		const judged = objectiveOf(await teamSeason(), "keepPlayer");
		assert.isFalse(judged!.met);
		player.tid = g.get("userTid");
		await idb.cache.players.put(player);
	});

	test("the season's profit is revenues minus expenses in millions", async () => {
		const row = await teamSeason();
		const [firstRevenue] = Object.keys(
			row.revenues,
		) as (keyof typeof row.revenues)[];
		const [firstExpense] = Object.keys(
			row.expenses,
		) as (keyof typeof row.expenses)[];
		for (const key of Object.keys(
			row.revenues,
		) as (keyof typeof row.revenues)[]) {
			row.revenues[key] = 0;
		}
		for (const key of Object.keys(
			row.expenses,
		) as (keyof typeof row.expenses)[]) {
			row.expenses[key] = 0;
		}
		row.revenues[firstRevenue!] = 30000;
		row.expenses[firstExpense!] = 12000;
		await idb.cache.teamSeasons.put(row);
		assert.strictEqual(
			(await seasonResultFor(g.get("userTid"), g.get("season")))!.profit,
			18,
		);
	});

	test("without an owner the letter comes from The Owner", async () => {
		await idb.cache.executives.delete(OWNER_EID);
		bumpExecutiveVersion();
		resetExecutiveState();
		await genMessage(NO_DELTAS, NO_DELTAS);
		const [message] = await idb.cache.messages.getAll();
		assert.strictEqual(message!.from, "The Owner");
	});

	test("a patient owner keeps a user whose mood a norm owner would fire on", async () => {
		const row = await teamSeason();
		row.ownerMood = { ...MOOD_JUST_PAST_NEUTRAL_LIMIT };
		await idb.cache.teamSeasons.put(row);
		await genMessage(NO_DELTAS, NO_DELTAS);
		assert.isFalse(g.get("gameOver"));

		await installOwner(ownerWith({ patience: 0.5 }));
		await idb.cache.messages.clear();
		await genMessage(NO_DELTAS, NO_DELTAS);
		assert.isTrue(g.get("gameOver"));
	});
	test("a season with a playoff spot and every objective met is never fired on, however low the mood", async () => {
		const row = await teamSeason();
		row.ownerMood = { wins: -FAR_FROM_FIRING, playoffs: 0, money: 0 };
		row.playoffRoundsWon = 0;
		row.ownerObjectives = [{ kind: "wins", target: 9, met: true }];
		await idb.cache.teamSeasons.put(row);
		await genMessage(NO_DELTAS, NO_DELTAS);
		assert.isFalse(g.get("gameOver"));

		row.ownerObjectives = [{ kind: "wins", target: 9, met: false }];
		await idb.cache.teamSeasons.put(row);
		await idb.cache.messages.clear();
		await genMessage(NO_DELTAS, NO_DELTAS);
		assert.isTrue(g.get("gameOver"));
	});

	test("a missed postseason is not shielded even with every objective met", async () => {
		const row = await teamSeason();
		row.ownerMood = { wins: -FAR_FROM_FIRING, playoffs: 0, money: 0 };
		row.playoffRoundsWon = -1;
		row.ownerObjectives = [{ kind: "wins", target: 9, met: true }];
		await idb.cache.teamSeasons.put(row);
		await genMessage(NO_DELTAS, NO_DELTAS);
		assert.isTrue(g.get("gameOver"));
	});

	test("a challenge mode still fires after a shielded season", async () => {
		const row = await teamSeason();
		row.playoffRoundsWon = 3;
		row.ownerObjectives = [{ kind: "wins", target: 9, met: true }];
		await idb.cache.teamSeasons.put(row);
		g.setWithoutSavingToDB("challengeFiredMissPlayoffs", true);
		try {
			await genMessage(NO_DELTAS, NO_DELTAS);
			assert.isFalse(g.get("gameOver"));
			row.playoffRoundsWon = -1;
			await idb.cache.teamSeasons.put(row);
			await idb.cache.messages.clear();
			await genMessage(NO_DELTAS, NO_DELTAS);
			assert.isTrue(g.get("gameOver"));
		} finally {
			g.setWithoutSavingToDB("challengeFiredMissPlayoffs", false);
		}
	});

	test("an agreed rebuild gives the user more rope than the owner's patience alone", async () => {
		const row = await teamSeason();
		const traits = ownerWith({ patience: 0.5 }).traits;
		const between =
			(fireThreshold(traits, "rebuild") + fireThreshold(traits)) / 2;
		row.ownerMood = { wins: between, playoffs: 0, money: 0 };
		await idb.cache.teamSeasons.put(row);
		await installOwner(ownerWith({ patience: 0.5 }));
		await genMessage(NO_DELTAS, NO_DELTAS);
		assert.isTrue(g.get("gameOver"));

		g.setWithoutSavingToDB("gameOver", false);
		row.ownerPlanTerm = {
			direction: "rebuild",
			from: g.get("season"),
			through: g.get("season") + 1,
		};
		await idb.cache.teamSeasons.put(row);
		await idb.cache.messages.clear();
		await genMessage(NO_DELTAS, NO_DELTAS);
		assert.isFalse(g.get("gameOver"));
	});
});
