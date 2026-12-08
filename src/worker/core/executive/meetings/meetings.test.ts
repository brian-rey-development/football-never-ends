import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type {
	CoachExecutive,
	Executive,
	GmExecutive,
	OwnerExecutive,
} from "../../../../common/executiveTypes.ts";
import type { MeetingResult } from "../../../../common/meetingsTypes.ts";
import {
	coordinatorsOf,
	makeCoach,
	makeGm,
	makeOwner,
} from "../../../../test/gmFixtures.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { holdMeeting, meetingOptions } from "../../../api/meetings.ts";
import { loadHistory } from "./meetings.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { DASH } from "./dash.ts";
import { bumpExecutiveVersion } from "../kernel/executiveWrites.ts";
import { isCoordinator } from "../kernel/roles.ts";
import { loadStaffContext } from "../kernel/staffContext.ts";
import { createFootballLeague } from "../testing/footballLeagueFixture.ts";

const OWNER_EID = 910_001;
const COACH_EID = 910_002;
const GM_EID = 910_003;
const RIVAL_OWNER_EID = 910_004;
const RIVAL_TID = 7;
const SEEDS = 60;
const FIRST_SEED = 1000;

let userTid: number;
let rivalGm: GmExecutive;

const replace = async (person: Executive) => {
	await idb.cache.executives.put(person);
	bumpExecutiveVersion();
};

const retire = async (role: Executive["role"], tid: number) => {
	for (const person of await idb.cache.executives.getAll()) {
		const open = person.tenures.some(
			(t) => t.end === undefined && t.tid === tid,
		);
		if (person.role === role && open) {
			await idb.cache.executives.delete(person.eid);
		}
	}
};

const install = async (
	owner: OwnerExecutive,
	coach: CoachExecutive,
	gm: GmExecutive,
) => {
	await retire("owner", userTid);
	await retire("coach", userTid);
	await retire("gm", RIVAL_TID);
	await retire("oc", userTid);
	await retire("dc", userTid);
	for (const person of [owner, coach, gm, ...coordinatorsOf(coach)]) {
		await replace(person);
	}
};

const freshPeople = (
	ownerTraits: Partial<OwnerExecutive["traits"]> = {},
	coachTraits: Partial<CoachExecutive["traits"]> = {},
	gmTraits: Partial<GmExecutive["traits"]> = {},
) => {
	const owner = makeOwner(OWNER_EID, userTid);
	const coach = makeCoach(COACH_EID, userTid);
	const gm = makeGm({ eid: GM_EID, tid: RIVAL_TID });
	return {
		owner: { ...owner, traits: { ...owner.traits, ...ownerTraits } },
		coach: { ...coach, traits: { ...coach.traits, ...coachTraits } },
		gm: { ...gm, traits: { ...gm.traits, ...gmTraits } },
	};
};

const setUp = async (
	ownerTraits?: Partial<OwnerExecutive["traits"]>,
	coachTraits?: Partial<CoachExecutive["traits"]>,
	gmTraits?: Partial<GmExecutive["traits"]>,
) => {
	const people = freshPeople(ownerTraits, coachTraits, gmTraits);
	await install(people.owner, people.coach, people.gm);
	return people;
};

const team = async () => (await idb.cache.teams.get(userTid))!;

const row = async () =>
	(await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		userTid,
		g.get("season"),
	]))!;

const setGames = async (won: number) => {
	await idb.cache.teamSeasons.put({ ...(await row()), won, lost: 0, tied: 0 });
};

const meet = (input: unknown) => holdMeeting(input);

const resetBudget = async () => {
	const t = await team();
	await idb.cache.teams.put({
		...t,
		budget: { ...t.budget, coaching: 40, facilities: 40 },
	});
};

const outcomeOf = (result: MeetingResult) => {
	assert.isTrue(result.ok);
	return result.ok ? result : assert.fail("blocked");
};

// Replays one meeting under many seeds, with the person's memories wiped each time, until one comes out the wanted way
const until = async (
	person: Executive,
	input: Record<string, unknown>,
	wanted: (result: Extract<MeetingResult, { ok: true }>) => boolean,
	prepare: () => Promise<void> = () => Promise.resolve(),
) => {
	for (let seed = FIRST_SEED; seed < FIRST_SEED + SEEDS; seed++) {
		g.setWithoutSavingToDB("scoutingSeed", seed);
		await replace({ ...person, memories: [] });
		await prepare();
		const result = await meet({ eid: person.eid, ...input });
		if (result.ok && wanted(result)) {
			return result;
		}
	}
	return assert.fail(
		`no seed gave the wanted outcome for ${String(input.topic)}`,
	);
};

beforeAll(async () => {
	await createFootballLeague();
	userTid = g.get("userTid");
	g.setWithoutSavingToDB("gracePeriodEnd", g.get("season"));
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("budget", true);
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

beforeEach(async () => {
	const t = await team();
	await idb.cache.teams.put({
		...t,
		budget: { ...t.budget, coaching: 40, facilities: 40 },
	});
	await setGames(0);
	const { owner, coach, gm } = await setUp();
	rivalGm = gm;
	assert.strictEqual(owner.eid, OWNER_EID);
	assert.strictEqual(coach.eid, COACH_EID);
});

describe("holdMeeting validation", () => {
	test("rejects input that is not a request", async () => {
		assert.deepEqual(await meet(undefined), {
			ok: false,
			reason: "unknownPerson",
		});
		assert.deepEqual(
			await meet({ eid: 1.5, topic: "budget", approach: "ask" }),
			{
				ok: false,
				reason: "unknownPerson",
			},
		);
		assert.deepEqual(
			await meet({ eid: OWNER_EID, topic: "x", approach: "ask" }),
			{
				ok: false,
				reason: "badTopic",
			},
		);
		assert.deepEqual(
			await meet({ eid: OWNER_EID, topic: "budget", approach: "x" }),
			{
				ok: false,
				reason: "badApproach",
			},
		);
	});

	test("an unknown person and one who is not the user's are turned away", async () => {
		assert.deepEqual(
			await meet({
				eid: 999_999,
				topic: "budget",
				approach: "ask",
				choice: "coaching",
			}),
			{
				ok: false,
				reason: "unknownPerson",
			},
		);
		await replace(makeOwner(RIVAL_OWNER_EID, RIVAL_TID));
		assert.deepEqual(
			await meet({
				eid: RIVAL_OWNER_EID,
				topic: "budget",
				approach: "ask",
				choice: "coaching",
			}),
			{ ok: false, reason: "notYours" },
		);
		const [mine] = (await idb.cache.executives.getAll()).filter(
			(p) =>
				p.role === "gm" &&
				p.tenures.some((t) => t.end === undefined && t.tid === userTid),
		);
		if (mine !== undefined) {
			assert.deepEqual(
				await meet({ eid: mine.eid, topic: "tradeTalks", approach: "ask" }),
				{
					ok: false,
					reason: "notYours",
				},
			);
		}
	});

	test("a topic must belong to the person's role and its choice must be valid", async () => {
		assert.deepEqual(
			await meet({
				eid: OWNER_EID,
				topic: "scheme",
				approach: "ask",
				choice: "airRaid",
			}),
			{
				ok: false,
				reason: "badTopic",
			},
		);
		assert.deepEqual(
			await meet({ eid: OWNER_EID, topic: "budget", approach: "ask" }),
			{
				ok: false,
				reason: "badChoice",
			},
		);
		assert.deepEqual(
			await meet({
				eid: COACH_EID,
				topic: "scheme",
				approach: "ask",
				choice: "proStyle",
			}),
			{
				ok: false,
				reason: "badChoice",
			},
		);
	});

	test("asking about a player needs one from that GM's own roster", async () => {
		assert.deepEqual(
			await meet({ eid: GM_EID, topic: "askPlayer", approach: "ask" }),
			{
				ok: false,
				reason: "badPlayer",
			},
		);
		const mine = (
			await idb.cache.players.indexGetAll("playersByTid", userTid)
		)[0]!;
		assert.deepEqual(
			await meet({
				eid: GM_EID,
				topic: "askPlayer",
				approach: "ask",
				pid: mine.pid,
			}),
			{
				ok: false,
				reason: "badPlayer",
			},
		);
	});

	test("no meetings in the fantasy draft", async () => {
		g.setWithoutSavingToDB("phase", PHASE.FANTASY_DRAFT);
		try {
			assert.deepEqual(
				await meet({ eid: OWNER_EID, topic: "plan", approach: "contend" }),
				{
					ok: false,
					reason: "draftPhase",
				},
			);
		} finally {
			g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		}
	});
});

describe("owner meetings", () => {
	test("a budget yes raises the asked expense and nothing else", async () => {
		const { owner } = await setUp({ frugality: 0.1, ambition: 0.9 });
		const before = await team();
		const result = await until(
			owner,
			{ topic: "budget", approach: "ask", choice: "coaching" },
			(r) => r.outcome === "agreed",
			resetBudget,
		);
		const after = await team();
		assert.isDefined(result.effect);
		assert.strictEqual(after.budget.coaching, before.budget.coaching + 10);
		assert.strictEqual(after.budget.facilities, before.budget.facilities);
	});

	test("a budget refusal changes nothing and records the line", async () => {
		const { owner } = await setUp({ frugality: 0.95, ambition: 0.1 });
		const before = await team();
		const result = await until(
			owner,
			{ topic: "budget", approach: "insist", choice: "facilities" },
			(r) => r.outcome === "refused" || r.outcome === "refusedAnnoyed",
			resetBudget,
		);
		assert.isUndefined(result.effect);
		assert.deepEqual((await team()).budget, before.budget);
		const [entry] = await loadHistory(OWNER_EID);
		assert.strictEqual(entry?.line, result.line);
		assert.strictEqual(entry?.approach, "insist");
	});

	test("the budget never passes the top level", async () => {
		const { owner } = await setUp({ frugality: 0.1, ambition: 0.9 });
		const t = await team();
		await idb.cache.teams.put({ ...t, budget: { ...t.budget, coaching: 97 } });
		await until(
			owner,
			{ topic: "budget", approach: "ask", choice: "coaching" },
			(r) => r.effect !== undefined,
		);
		assert.isAtMost((await team()).budget.coaching, 100);
	});

	test("a second meeting that week is refused with a reason, and the owner stops at two a season", async () => {
		await meet({ eid: OWNER_EID, topic: "plan", approach: "contend" });
		assert.deepEqual(
			await meet({ eid: OWNER_EID, topic: "plan", approach: "rebuild" }),
			{
				ok: false,
				reason: "metThisWeek",
			},
		);
		await setGames(1);
		outcomeOf(
			await meet({ eid: OWNER_EID, topic: "plan", approach: "rebuild" }),
		);
		await setGames(2);
		assert.deepEqual(
			await meet({ eid: OWNER_EID, topic: "coachJob", approach: "keep" }),
			{
				ok: false,
				reason: "ownerLimit",
			},
		);
	});

	test("patience nudges the mood once a season and never past the cap", async () => {
		const { owner } = await setUp({ patience: 0.9, ambition: 0.1 });
		const current = await row();
		await idb.cache.teamSeasons.put({
			...current,
			ownerMood: { money: 0, playoffs: 0, wins: 0.99 },
		});
		await until(
			owner,
			{ topic: "patience", approach: "ask" },
			(r) => r.effect !== undefined,
		);
		assert.isAtMost((await row()).ownerMood!.wins, 1);
		await setGames(1);
		assert.deepEqual(
			await meet({ eid: OWNER_EID, topic: "patience", approach: "ask" }),
			{
				ok: false,
				reason: "alreadyGranted",
			},
		);
	});

	test("agreeing to a firing lets the head coach go", async () => {
		const { owner } = await setUp({
			involvement: 0.9,
			ambition: 0.9,
			patience: 0.1,
		});
		await until(
			owner,
			{ topic: "coachJob", approach: "fire" },
			(r) => r.outcome === "agreed",
			() => replace(makeCoach(COACH_EID, userTid)),
		);
		const coach = (await idb.cache.executives.get(COACH_EID))!;
		assert.isDefined(coach.tenures.find((t) => t.end !== undefined));
		const stillThere = (await idb.cache.executives.getAll())
			.filter(isCoordinator)
			.filter((p) => p.tenures.some((t) => !t.end && t.tid === userTid));
		assert.isEmpty(stillThere);
		await setGames(1);
		const options = await meetingOptions(OWNER_EID);
		assert.strictEqual(
			options?.topics.find((t) => t.topic === "coachJob")?.reason,
			"noCoach",
		);
	});
});

describe("head coach meetings", () => {
	test("a scheme yes changes his offense on his record", async () => {
		const { coach } = await setUp({}, { offense: 0.2 });
		await until(
			coach,
			{ topic: "scheme", approach: "ask", choice: "airRaid" },
			(r) => r.outcome === "agreed",
		);
		const next = (await idb.cache.executives.get(COACH_EID)) as CoachExecutive;
		assert.strictEqual(next.scheme.offense, "airRaid");
		assert.strictEqual(next.scheme.defense, "fourThree");
		const staff = (await loadStaffContext()).forTeam(userTid);
		assert.deepStrictEqual(staff.scheme, next.scheme);
	});

	test("a scheme yes still reaches the team when it has no offensive coordinator", async () => {
		const { coach } = await setUp({}, { offense: 0.2 });
		await retire("oc", userTid);
		bumpExecutiveVersion();
		await until(
			coach,
			{ topic: "scheme", approach: "ask", choice: "airRaid" },
			(r) => r.outcome === "agreed",
		);
		const staff = (await loadStaffContext()).forTeam(userTid);
		assert.strictEqual(staff.scheme?.offense, "airRaid");
	});

	test("a training yes sets the team's focus and keeps its intensity", async () => {
		const { coach } = await setUp({}, {});
		const t = await team();
		await idb.cache.teams.put({
			...t,
			training: { focus: "balanced", intensity: "hard" },
		});
		await until(
			coach,
			{ topic: "training", approach: "ask", choice: "passRush" },
			(r) => r.effect !== undefined,
		);
		assert.deepEqual((await team()).training, {
			focus: "passRush",
			intensity: "hard",
		});
	});

	test("a young player yes nudges his youth style and the memory names the player", async () => {
		const { coach } = await setUp({}, { youth: 0.9 });
		await until(
			coach,
			{ topic: "youngPlayer", approach: "ask" },
			(r) => r.effect !== undefined,
		);
		const next = (await idb.cache.executives.get(COACH_EID)) as CoachExecutive;
		assert.closeTo(next.traits.youth, 0.92, 1e-9);
		assert.lengthOf(next.memories[0]!.pids, 1);
	});

	test("a no leaves everything he runs as it was", async () => {
		const { coach } = await setUp({}, { offense: 0.95 });
		await until(
			coach,
			{ topic: "scheme", approach: "insist", choice: "spread" },
			(r) => r.outcome !== "agreed" && r.outcome !== "agreedReluctantly",
		);
		const next = (await idb.cache.executives.get(COACH_EID)) as CoachExecutive;
		assert.strictEqual(next.scheme.offense, "proStyle");
	});
});

describe("GM meetings", () => {
	const topPlayer = async () => {
		const players = await idb.cache.players.indexGetAll(
			"playersByTid",
			RIVAL_TID,
		);
		return players.toSorted((a, b) => b.value - a.value)[0]!;
	};

	test("asking about his best player gets an untouchable answer, and about his worst an available one", async () => {
		const { gm } = await setUp({}, {}, { candor: 0.95, endowment: 0.5 });
		const players = (
			await idb.cache.players.indexGetAll("playersByTid", RIVAL_TID)
		).toSorted((a, b) => b.value - a.value);
		const best = await until(
			gm,
			{ topic: "askPlayer", approach: "ask", pid: players[0]!.pid },
			(r) => r.stance !== undefined,
		);
		assert.strictEqual(best.stance, "untouchable");
		assert.include(best.line, players[0]!.lastName);
		const worst = await until(
			gm,
			{ topic: "askPlayer", approach: "ask", pid: players.at(-1)!.pid },
			(r) => r.stance !== undefined,
		);
		assert.strictEqual(worst.stance, "available");
	});

	test("trade talks that go well make the GM warmer and show it as a word", async () => {
		const { gm } = await setUp({}, {}, { activity: 0.95 });
		const result = await until(
			gm,
			{ topic: "tradeTalks", approach: "ask" },
			(r) => r.outcome === "agreed",
		);
		assert.include(["Warm", "Neutral", "Trusting"], result.relationship);
		const options = await meetingOptions(GM_EID);
		assert.strictEqual(
			options?.topics.find((t) => t.topic === "tradeTalks")?.reason,
			"metThisWeek",
		);
		assert.isDefined(await topPlayer());
		void rivalGm;
	});

	test("smoothing things over is offered only after a bad memory", async () => {
		await setUp();
		const before = await meetingOptions(GM_EID);
		assert.strictEqual(
			before?.topics.find((t) => t.topic === "grievance")?.reason,
			"noGrievance",
		);
		const sour: GmExecutive = {
			...rivalGm,
			memories: [
				{
					kind: "rejectedOffer",
					season: g.get("season"),
					week: 0,
					intensity: 0.8,
					valence: -0.8,
					pids: [],
					dpids: [],
				},
			],
		};
		await replace(sour);
		const after = await meetingOptions(GM_EID);
		assert.isTrue(
			after?.topics.find((t) => t.topic === "grievance")?.available,
		);
		assert.strictEqual(after?.relationship, "Strained");
	});
});

describe("options and history", () => {
	test("options list every topic with its approaches, choices and availability", async () => {
		const options = await meetingOptions(OWNER_EID);
		assert.strictEqual(options?.role, "owner");
		assert.sameMembers(
			options!.topics.map((t) => t.topic),
			["budget", "patience", "plan", "coachJob"],
		);
		const budget = options!.topics.find((t) => t.topic === "budget")!;
		assert.deepEqual(budget.approaches, ["ask", "insist"]);
		assert.deepEqual(budget.choices, ["coaching", "facilities"]);
		assert.isTrue(budget.available);
		const coach = await meetingOptions(COACH_EID);
		const scheme = coach!.topics.find((t) => t.topic === "scheme")!;
		assert.notInclude(scheme.choices ?? [], "proStyle");
		assert.isUndefined(await meetingOptions(RIVAL_OWNER_EID));
	});

	test("history is newest first and carries no hidden numbers", async () => {
		await meet({ eid: COACH_EID, topic: "confidence", approach: "back" });
		await setGames(1);
		await meet({
			eid: COACH_EID,
			topic: "training",
			approach: "ask",
			choice: "passing",
		});
		const rows = await loadHistory(COACH_EID);
		assert.deepEqual(
			rows.map((r) => r.topic),
			["training", "confidence"],
		);
		for (const entry of rows) {
			assert.notProperty(entry, "valence");
			assert.notProperty(entry, "intensity");
			assert.notMatch(entry.line, /undefined/);
			assert.notMatch(entry.line, DASH);
		}
		assert.deepEqual(await loadHistory(999_999), []);
	});
});
