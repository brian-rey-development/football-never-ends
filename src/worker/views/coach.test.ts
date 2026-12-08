import type { View } from "@fne/contract";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { cleanup } from "../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../test/timeouts.ts";
import { assertNoHiddenFields } from "../core/executive/testing/assertNoHiddenFields.ts";
import { createFootballLeague } from "../core/executive/testing/footballLeagueFixture.ts";
import {
	currentCoaches,
	currentCoordinators,
	currentOwners,
	plantStaffSentinels,
	sentinelsForStaff,
} from "../core/executive/testing/staffSentinels.ts";
import g from "../util/g.ts";
import coach from "./coach.ts";

const load = (eid: number, updateEvents: string[] = ["firstRun"]) =>
	coach.load({
		inputs: { eid },
		updateEvents: new Set(updateEvents as never),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	});

beforeAll(async () => {
	await createFootballLeague();
	await plantStaffSentinels();
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

describe("coach view", () => {
	test("a head coach has grades with a field size and passes assertNoHiddenFields", async () => {
		const coaches = await currentCoaches();
		const employed = coaches.find((c) => c.tenures.some((t) => !t.end))!;
		const payload = (await load(employed.eid)) as unknown as View<"coach">;
		assert.strictEqual(payload.placement.status, "pro");
		assert.isDefined(payload.team);
		assert.isAtLeast(payload.gradedAmong, 32);
		for (const skill of [
			"development",
			"offense",
			"defense",
			"talentEvaluation",
		] as const) {
			assert.isAtLeast(payload.grades[skill].stars, 1);
			assert.isAtMost(payload.grades[skill].stars, 5);
			assert.isAtLeast(payload.grades[skill].rank, 1);
		}
		assertNoHiddenFields(
			payload,
			sentinelsForStaff(
				coaches,
				await currentOwners(),
				await currentCoordinators(),
			),
		);
	});

	test("a tenure that began before the league's first season is named, not given invented results", async () => {
		const coaches = await currentCoaches();
		const founder = coaches.find(
			(c) =>
				c.tenures[0] !== undefined &&
				c.tenures[0].start.season < g.get("startingSeason"),
		);
		if (!founder) {
			return;
		}
		const payload = (await load(founder.eid)) as unknown as View<"coach">;
		assert.strictEqual(
			payload.recordGap?.since,
			founder.tenures[0]!.start.season,
		);
		assert.isAbove(payload.recordGap!.firstSeason, payload.recordGap!.since);
		assert.isTrue(
			payload.seasons.every(
				(row) => row.season >= payload.recordGap!.firstSeason,
			),
		);
	});

	test("a coach without a team is available or retired, never a team link", async () => {
		const idle = (await currentCoaches()).find(
			(c) => !c.tenures.some((t) => !t.end),
		);
		if (!idle) {
			return;
		}
		const payload = (await load(idle.eid)) as unknown as View<"coach">;
		assert.isUndefined(payload.team);
		assert.include(
			["available", "retired", "college"],
			payload.placement.status,
		);
	});

	test("an unknown id and an owner id return an error message", async () => {
		const owner = (await currentOwners())[0]!;
		assert.property((await load(owner.eid)) as object, "errorMessage");
		assert.property((await load(Number.NaN)) as object, "errorMessage");
	});

	test("it reloads on a team update and skips an unrelated one", async () => {
		const eid = (await currentCoaches())[0]!.eid;
		const skip = await coach.load({
			inputs: { eid },
			updateEvents: new Set(["clearInbox"] as never),
			prevInputs: { eid },
			prevOutput: {},
			conditions: {},
		});
		assert.isUndefined(skip);
		const again = await coach.load({
			inputs: { eid },
			updateEvents: new Set(["team"] as never),
			prevInputs: { eid },
			prevOutput: {},
			conditions: {},
		});
		assert.isDefined(again);
	});
});
