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
import staff from "./staff.ts";
import training from "./training.ts";

type Loadable = { load: (args: never) => unknown };

const run = async (view: Loadable) =>
	(await view.load({
		inputs: {},
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	} as never)) as Record<string, unknown>;

const sentinels = async () =>
	sentinelsForStaff(
		await currentCoaches(),
		await currentOwners(),
		await currentCoordinators(),
	);

beforeAll(async () => {
	await createFootballLeague();
	await plantStaffSentinels();
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

describe("staff view", () => {
	test("shows the user's owner and head coach with meeting options", async () => {
		const payload = (await run(staff)) as {
			team: { tid: number };
			owner?: object;
			coach?: { grades?: object; gradedAmong: number };
			ownerMeetings?: { options: { topics: unknown[] } };
			coachMeetings?: { options: { topics: unknown[] } };
		};
		assert.strictEqual(payload.team.tid, FIXTURE_USER_TID);
		assert.isDefined(payload.owner);
		assert.isDefined(payload.coach?.grades);
		assert.isAbove(payload.coach!.gradedAmong, 1);
		assert.isAbove(payload.ownerMeetings!.options.topics.length, 0);
		assert.isAbove(payload.coachMeetings!.options.topics.length, 0);
	});

	test("shows both coordinators with their schemes and tenure", async () => {
		const payload = (await run(staff)) as {
			coach: { since: number };
			oc?: { scheme: string; since: number; born: { year: number } };
			dc?: { scheme: string; since: number; born: { year: number } };
		};
		const [oc, dc] = (await currentCoordinators()).filter((p) =>
			p.tenures.some((t) => !t.end && t.tid === FIXTURE_USER_TID),
		);
		assert.strictEqual(payload.oc?.scheme, oc!.scheme);
		assert.strictEqual(payload.dc?.scheme, dc!.scheme);
		assert.strictEqual(payload.oc?.since, payload.coach.since);
		assert.strictEqual(payload.dc?.born.year, dc!.born.year);
	});

	test("carries no hidden trait, archetype or voice", async () => {
		assertNoHiddenFields(await run(staff), await sentinels());
	});
});

describe("training view", () => {
	test("offers every focus and intensity with the coach's suggestion", async () => {
		const payload = (await run(training)) as {
			plan: { focus: string };
			suggested: { focus: string };
			foci: { focus: string }[];
			intensities: unknown[];
		};
		assert.isAbove(payload.foci.length, 1);
		assert.strictEqual(payload.intensities.length, 3);
		assert.include(
			payload.foci.map((f) => f.focus),
			payload.suggested.focus,
		);
	});

	// The plan's intensity is the user's own setting and only shares its name with a GM voice key
	test("carries no hidden trait, archetype or voice", async () => {
		const { plan, suggested, intensities, ...rest } = await run(training);
		assert.isDefined(plan);
		assert.isDefined(suggested);
		assert.isDefined(intensities);
		assertNoHiddenFields(rest, await sentinels());
	});
});
