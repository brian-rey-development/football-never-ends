import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { cleanup } from "../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../test/timeouts.ts";
import { assertNoHiddenFields } from "../core/executive/testing/assertNoHiddenFields.ts";
import {
	FIXTURE_USER_TID,
	createFootballLeague,
} from "../core/executive/testing/footballLeagueFixture.ts";
import {
	currentCoaches,
	currentCoordinators,
	currentOwners,
	plantStaffSentinels,
	sentinelsForStaff,
} from "../core/executive/testing/staffSentinels.ts";
import { GRADED_SKILLS } from "../../common/staffSkills.ts";
import coaches from "./coaches.ts";

const NUM_TEAMS = 32;

const load = async () =>
	(await coaches.load({
		inputs: {},
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	})) as NonNullable<Awaited<ReturnType<typeof coaches.load>>>;

beforeAll(async () => {
	await createFootballLeague();
	await plantStaffSentinels();
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

describe("coaches view", () => {
	test("lists one row per team with a head coach, grades and a scheme", async () => {
		const { heads, userTid, canHire } = await load();
		assert.strictEqual(heads.length, NUM_TEAMS);
		assert.strictEqual(userTid, FIXTURE_USER_TID);
		assert.isFalse(canHire);
		for (const row of heads) {
			assert.isDefined(row.coach);
			assert.isString(row.coach!.scheme.offense);
			assert.isAtLeast(row.coach!.grades.development!.stars, 1);
			assert.strictEqual(row.coach!.job.seasons, 0);
		}
	});

	test("lists the coordinators of every team with the grades of their role", async () => {
		const { ocs, dcs } = await load();
		for (const [role, rows] of [
			["oc", ocs],
			["dc", dcs],
		] as const) {
			assert.lengthOf(rows, NUM_TEAMS);
			for (const row of rows) {
				assert.strictEqual(row.coach!.role, role);
				assert.sameMembers(Object.keys(row.coach!.grades), [
					...GRADED_SKILLS[role],
				]);
				assert.strictEqual(row.coach!.gradedAmong, NUM_TEAMS);
			}
		}
	});

	test("the available list carries public facts and passes assertNoHiddenFields", async () => {
		const payload = await load();
		for (const row of payload.available) {
			assert.isNumber(row.age);
			assert.isAtLeast(row.grades.discipline!.rank, 1);
		}
		assertNoHiddenFields(
			payload,
			sentinelsForStaff(
				await currentCoaches(),
				await currentOwners(),
				await currentCoordinators(),
			),
		);
	});

	test("it does nothing on an update it does not care about", async () => {
		const result = await coaches.load({
			inputs: {},
			updateEvents: new Set(["clearInbox"] as never),
			prevInputs: undefined,
			prevOutput: {},
			conditions: {},
		});
		assert.isUndefined(result);
	});
});
