import { afterAll, afterEach, assert, beforeAll, describe, test } from "vitest";
import { cleanup } from "../../test/smoke-helpers.ts";
import {
	assertNoHiddenFields,
	sentinelsFor,
} from "../core/executive/testing/assertNoHiddenFields.ts";
import {
	FIXTURE_USER_TID,
	createFootballLeague,
	currentExecutives,
	plantSentinels,
} from "../core/executive/testing/footballLeagueFixture.ts";
import {
	currentCoaches,
	currentCoordinators,
	currentOwners,
	plantStaffSentinels,
	sentinelsForStaff,
} from "../core/executive/testing/staffSentinels.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import frontOffices from "./frontOffices.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../test/timeouts.ts";

const NUM_TEAMS = 32;

const load = async () =>
	(await frontOffices.load({
		inputs: {},
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	})) as NonNullable<Awaited<ReturnType<typeof frontOffices.load>>>;

beforeAll(async () => {
	await createFootballLeague();
	await plantSentinels();
	await plantStaffSentinels();
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

afterEach(() => {
	g.setWithoutSavingToDB("godMode", false);
});

describe("frontOffices", () => {
	test("lists one row per AI team and the user's own row", async () => {
		const { rows } = await load();
		assert.strictEqual(rows.length, NUM_TEAMS);
		const own = rows.filter((r) => r.user);
		assert.deepStrictEqual(
			own.map((r) => r.tid),
			[FIXTURE_USER_TID],
		);
		assert.notInclude(
			rows.filter((r) => !r.user).map((r) => r.tid),
			FIXTURE_USER_TID,
		);
		assert.deepStrictEqual(
			rows.map((r) => r.tid),
			rows.map((r) => r.tid).toSorted((a, b) => a - b),
		);
	});

	test("the user's row shows the user's GM name and face, with no quote or background", async () => {
		g.setWithoutSavingToDB("gmFirstName", "Ana");
		g.setWithoutSavingToDB("gmLastName", "Ruiz");
		g.setWithoutSavingToDB("gmFaceSeed", 77);
		g.setWithoutSavingToDB("gmGender", "female");
		const own = (await load()).rows.find((r) => r.user)!;
		assert.strictEqual(`${own.firstName} ${own.lastName}`, "Ana Ruiz");
		assert.deepStrictEqual(own.user, { faceSeed: 77 });
		assert.strictEqual(own.gender, "female");
		assert.isUndefined(own.lastQuote);
		assert.isUndefined(own.background);
		assert.strictEqual(own.tenureStartSeason, g.get("startingSeason"));
		const team = await idb.cache.teamSeasons.indexGet(
			"teamSeasonsByTidSeason",
			[FIXTURE_USER_TID, g.get("season")],
		);
		assert.strictEqual(own.job.won, team?.won);
	});

	test("a row has identity, tenure, record and the last quote only", async () => {
		const { rows } = await load();
		const planted = rows.find((r) => r.lastQuote && !r.user)!;
		assert.deepStrictEqual(Object.keys(planted).toSorted(), [
			"abbrev",
			"background",
			"born",
			"coach",
			"dc",
			"eid",
			"firstName",
			"gender",
			"job",
			"lastName",
			"lastQuote",
			"name",
			"oc",
			"owner",
			"region",
			"tenureStartSeason",
			"tid",
		]);
		assert.match(planted.lastQuote!.text, /^Newer quote/);
	});

	test("god mode off, the payload passes assertNoHiddenFields", async () => {
		const payload = await load();
		assertNoHiddenFields(payload, sentinelsFor(await currentExecutives()));
		assert.notProperty(payload, "hidden");
	});

	test("every row names an owner, a head coach and both coordinators with their schemes, and the payload hides their traits", async () => {
		const payload = await load();
		for (const row of payload.rows) {
			assert.isDefined(row.owner);
			assert.isDefined(row.coach);
			assert.isDefined(row.oc?.scheme);
			assert.isDefined(row.dc?.scheme);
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

	test("god mode on, hidden is present and carries an archetype", async () => {
		g.setWithoutSavingToDB("godMode", true);
		const payload = await load();
		const gms = await currentExecutives();
		assert.isTrue(payload.godMode);
		assert.strictEqual(
			payload.hidden!.byEid[gms[0]!.eid]!.archetype,
			gms[0]!.archetype,
		);
		assert.throws(() => assertNoHiddenFields(payload, sentinelsFor(gms)));
	});

	test("toggling god mode and reloading removes hidden again", async () => {
		g.setWithoutSavingToDB("godMode", true);
		assert.property(await load(), "hidden");
		g.setWithoutSavingToDB("godMode", false);
		const payload = await load();
		assert.notProperty(payload, "hidden");
		assertNoHiddenFields(payload, sentinelsFor(await currentExecutives()));
	});

	test("a GM with no team season yet has a zero record, not NaN", async () => {
		const { rows } = await load();
		for (const row of rows) {
			assert.deepStrictEqual(row.job, {
				seasons: 0,
				won: 0,
				lost: 0,
				tied: 0,
				playoffAppearances: 0,
				titles: 0,
			});
		}
	});

	test("it does nothing on an update it does not care about", async () => {
		const result = await frontOffices.load({
			inputs: {},
			updateEvents: new Set(["clearInbox"] as never),
			prevInputs: undefined,
			prevOutput: {},
			conditions: {},
		});
		assert.isUndefined(result);
		assert.isAbove((await idb.cache.executives.getAll()).length, 0);
	});
});
