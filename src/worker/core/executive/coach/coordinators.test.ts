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
} from "../../../../common/executiveTypes.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { idb } from "../../../db/idb.ts";
import { ensureExecutives } from "../gm/ensureExecutives.ts";
import { COACH_KEYS } from "../kernel/coachSpec.ts";
import {
	COORDINATOR_EID_BASE,
	nextCoordinatorEid,
	nextEid,
} from "../kernel/eids.ts";
import { bumpExecutiveVersion } from "../kernel/executiveWrites.ts";
import { isCoach, isCoordinator, isDc, isOc } from "../kernel/roles.ts";
import { loadStaffContext } from "../kernel/staffContext.ts";
import { openTenureOf } from "../kernel/tenure.ts";
import { setTraitMode } from "../testing/switches.ts";
import before from "../testing/staffV1.fixture.json" with { type: "json" };
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { coachGameEffects } from "./effects.ts";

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

const assertPlaysAsBefore = async () => {
	const staff = await loadStaffContext();
	for (const { tid, effects } of before.teams) {
		const { coachTraits, scheme } = staff.forTeam(tid);
		const old = oldCoachOn(tid);
		assert.deepStrictEqual(
			COACH_KEYS.map((key) => coachTraits[key]),
			oldValues(old),
			`traits of team ${tid}`,
		);
		assert.deepStrictEqual(scheme, old.scheme, `scheme of team ${tid}`);
		expect(
			coachGameEffects(coachTraits, scheme),
			`game effects of team ${tid}`,
		).toEqual(effects);
	}
};

const assertPairsEverywhere = async () => {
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
				openTenureOf(head!)!.start,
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
		await assertPairsEverywhere();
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

	test("plays every team as before", assertPlaysAsBefore);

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

	test("gains its coordinators and plays every team as before", async () => {
		await saveAsVersion1();
		await ensureExecutives();
		await assertPairsEverywhere();
		await assertPlaysAsBefore();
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
