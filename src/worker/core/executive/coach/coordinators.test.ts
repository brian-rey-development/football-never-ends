import "fake-indexeddb/auto";
import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "vitest";
import type {
	CoachExecutive,
	Executive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { idb } from "../../../db/idb.ts";
import { ensureExecutives } from "../gm/ensureExecutives.ts";
import { COACH_KEYS, DEFENSE_CALL_LEAN } from "../kernel/coachSpec.ts";
import { NEUTRAL_DC_TRAITS } from "../kernel/coordinatorSpec.ts";
import {
	COORDINATOR_EID_BASE,
	nextCoordinatorEid,
	nextEid,
} from "../kernel/eids.ts";
import { bumpExecutiveVersion } from "../kernel/executiveWrites.ts";
import { isCoach, isCoordinator, isDc, isOc } from "../kernel/roles.ts";
import { loadStaffContext, type TeamStaff } from "../kernel/staffContext.ts";
import { markNow } from "../kernel/store.ts";
import { openTenureOf } from "../kernel/tenure.ts";
import { setTraitMode } from "../testing/switches.ts";
import before from "../testing/staffV1.fixture.json" with { type: "json" };
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import {
	BLITZ_LEAN_PER_BLITZ_RATE,
	COACH_SKILL_SCALE,
	coachGameEffects,
	defenseLean,
	PENALTY_SPREAD_PER_SD,
	penaltyFactor,
	type CoachGameEffects,
} from "./effects.ts";
import { COACH_DEV_SCALE, NEUTRAL_PLAN, teamDevelopment } from "./training.ts";

// The coaches a founded league had before coordinators existed, with what each team's game read from them, captured from that code on the same seed
const OLD_COACHES = before.coaches as unknown as CoachExecutive[];

const all = async () =>
	(await idb.cache.executives.getAll()).toSorted((a, b) => a.eid - b.eid);

const openOn = <P extends Executive>(people: readonly P[], tid: number) =>
	people.filter((p) => openTenureOf(p)?.tid === tid);

const activeTids = async () =>
	(await idb.cache.teams.getAll()).filter((t) => !t.disabled).map((t) => t.tid);

const oldCoachOn = (tid: number) => openOn(OLD_COACHES, tid)[0]!;

const oldValues = ({ traits }: CoachExecutive) =>
	COACH_KEYS.map((key) => traits[key]);

// Coordinators who hold the values the head coach used to act with
const holdingOldValues = (team: TeamStaff): TeamStaff => {
	const { offense, defense, aggressiveness } = team.coachTraits;
	return {
		...team,
		ocTraits: {
			...team.ocTraits,
			passingKnowledge: offense,
			rushingKnowledge: offense,
		},
		dcTraits: {
			...team.dcTraits,
			passRushKnowledge: defense,
			coverageKnowledge: defense,
			runDefenseKnowledge: defense,
			blitzRate: aggressiveness,
		},
	};
};

// Game management began to act after the fixture was captured, so the comparison leaves it out
const withoutGameManagement = ({ scheme, ...effects }: CoachGameEffects) => {
	const { gameManagement: _, ...old } = scheme!;
	return { ...effects, scheme: old };
};

const assertKeepsTheOldHeadCoaches = async () => {
	const staff = await loadStaffContext();
	for (const { tid, effects } of before.teams) {
		const team = staff.forTeam(tid);
		const old = oldCoachOn(tid);
		assert.deepStrictEqual(
			COACH_KEYS.map((key) => team.coachTraits[key]),
			oldValues(old),
			`traits of team ${tid}`,
		);
		assert.deepStrictEqual(team.scheme, old.scheme, `scheme of team ${tid}`);
		const held = holdingOldValues(team);
		expect(
			withoutGameManagement(coachGameEffects(held, held.scheme)),
			`game effects of team ${tid}`,
		).toStrictEqual(effects);
	}
};

const assertPairsEverywhere = async (
	startUnder: (head: CoachExecutive) => TenureMark,
) => {
	const people = await all();
	for (const tid of await activeTids()) {
		const [head] = openOn(people.filter(isCoach), tid);
		const ocs = openOn(people.filter(isOc), tid);
		const dcs = openOn(people.filter(isDc), tid);
		assert.deepStrictEqual([ocs.length, dcs.length], [1, 1], `team ${tid}`);
		assert.strictEqual(ocs[0]!.scheme, head!.scheme.offense);
		assert.strictEqual(dcs[0]!.scheme, head!.scheme.defense);
		for (const coordinator of [...ocs, ...dcs]) {
			assert.strictEqual(openTenureOf(coordinator)!.hcEid, head!.eid);
			assert.deepStrictEqual(
				openTenureOf(coordinator)!.start,
				startUnder(head!),
			);
		}
	}
};

// The store as a version 1 save holds it: the old coaches and no coordinators
const saveAsVersion1 = async () => {
	for (const person of await all()) {
		if (isCoordinator(person)) {
			await idb.cache.executives.delete(person.eid);
		}
	}
	await idb.cache.executives.putAll(structuredClone(OLD_COACHES));
	bumpExecutiveVersion();
};

let founded: Executive[] = [];

beforeAll(async () => {
	await openTestLeague();
	await freshExecutives();
	founded = await all();
}, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

beforeEach(async () => {
	setTraitMode("drawn");
	await idb.cache.executives.clear();
	await idb.cache.executives.addAll(structuredClone(founded));
	bumpExecutiveVersion();
});

describe("a founded league", () => {
	test("gives every active team one coordinator of each side, the user's included", async () => {
		await assertPairsEverywhere((head) => openTenureOf(head)!.start);
	});

	test("numbers the coordinators after the owners and head coaches, in a range of their own", () => {
		const first = Math.min(...founded.filter(isCoordinator).map((p) => p.eid));
		assert.strictEqual(first, COORDINATOR_EID_BASE + 1);
	});

	test("gives the next owner, coach or GM the eid it had before coordinators existed", () => {
		const others = founded.filter((p) => !isCoordinator(p));
		assert.strictEqual(
			nextEid(founded),
			Math.max(...others.map((p) => p.eid)) + 1,
		);
		assert.strictEqual(
			nextCoordinatorEid(founded),
			Math.max(...founded.map((p) => p.eid)) + 1,
		);
	});

	test("draws the same head coaches as before, apart from the new attributes", () => {
		const coaches = founded.filter(isCoach).map((coach) => ({
			...coach,
			traits: {
				version: 1,
				...Object.fromEntries(
					COACH_KEYS.map((key) => [key, coach.traits[key]]),
				),
			},
		}));
		expect(coaches).toEqual(before.coaches);
	});

	test(
		"coordinators holding the old head coach's values play every team as before",
		assertKeepsTheOldHeadCoaches,
	);

	test("sets no scheme unless traits are drawn", async () => {
		setTraitMode("neutral");
		assert.isUndefined((await loadStaffContext()).forTeam(0).scheme);
	});

	test("writes nothing on the next reconcile", async () => {
		await ensureExecutives();
		assert.deepStrictEqual(await all(), founded);
	});
});

describe("an upgraded save", () => {
	test("keeps the old values and draws the new ones a founded league has", async () => {
		await saveAsVersion1();
		await ensureExecutives();
		assert.deepStrictEqual(
			(await all()).filter(isCoach),
			founded.filter(isCoach),
		);
	});

	test("gains its coordinators and keeps its head coaches' values", async () => {
		await saveAsVersion1();
		const upgradedAt = await markNow();
		await ensureExecutives();
		await assertPairsEverywhere(() => upgradedAt);
		await assertKeepsTheOldHeadCoaches();
		const upgraded = await all();
		await ensureExecutives();
		assert.deepStrictEqual(await all(), upgraded);
	});
});

// Each effect of one team in standard deviations of the attribute behind it, so one bound fits them all
const effectsOf = (team: TeamStaff): Record<string, number> => {
	const { composites, offenseOvr, defenseOvr } = coachGameEffects(
		team,
		undefined,
	);
	const factors = { ...composites, offenseOvr, defenseOvr };
	const blitz = defenseLean("fourThree", team.dcTraits.blitzRate).blitz;
	const development = teamDevelopment(team, NEUTRAL_PLAN);
	const { scheme } = coachGameEffects(team, {
		offense: "proStyle",
		defense: "fourThree",
	});
	return {
		...Object.fromEntries(
			Object.entries(factors).map(([key, factor]) => [
				key,
				(factor - 1) / COACH_SKILL_SCALE,
			]),
		),
		blitz:
			(blitz - DEFENSE_CALL_LEAN.fourThree.blitz) / BLITZ_LEAN_PER_BLITZ_RATE,
		penalties:
			(1 - penaltyFactor(team.coachTraits.discipline)) / PENALTY_SPREAD_PER_SD,
		// The timeout factor is linear in this, so a mean of 0 is a mean factor of 1
		gameManagement: scheme!.gameManagement!,
		...Object.fromEntries(
			["QB", "CB", "WR"].map((pos) => [
				`development ${pos}`,
				(development(pos)?.effectBonus ?? 0) / COACH_DEV_SCALE,
			]),
		),
	};
};

// Centering is exact before values are clamped to their range, so only the clamped tails leave anything behind
const MEAN_BOUND_SD = 0.1;

test("every coaching effect averages about zero across a drawn league", async () => {
	const staff = await loadStaffContext();
	const teams = (await activeTids()).map((tid) =>
		effectsOf(staff.forTeam(tid)),
	);
	assert.lengthOf(teams, 32);
	for (const key of Object.keys(teams[0]!)) {
		const mean =
			teams.reduce((sum, effects) => sum + effects[key]!, 0) / teams.length;
		assert.closeTo(mean, 0, MEAN_BOUND_SD, key);
	}
});

describe("a team without a coordinator", () => {
	test("gets nothing from that side and keeps the other", async () => {
		const tid = 5;
		const [dc] = openOn((await all()).filter(isDc), tid);
		await idb.cache.executives.delete(dc!.eid);
		bumpExecutiveVersion();
		const team = (await loadStaffContext()).forTeam(tid);
		assert.strictEqual(team.dcTraits, NEUTRAL_DC_TRAITS);
		const effects = coachGameEffects(team, undefined);
		assert.strictEqual(effects.defenseOvr, 1);
		assert.notStrictEqual(effects.offenseOvr, 1);
	});
});

describe("a team that leaves the league", () => {
	test("loses its coordinators with its head coach", async () => {
		const team = (await idb.cache.teams.get(5))!;
		await idb.cache.teams.put({ ...team, disabled: true });
		try {
			await ensureExecutives();
			assert.lengthOf(openOn(await all(), 5), 0);
			assert.isUndefined((await loadStaffContext()).forTeam(5).scheme);
		} finally {
			await idb.cache.teams.put(team);
		}
	});
});
