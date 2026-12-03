import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type {
	OwnerPlan,
	OwnerPlanTerm,
} from "../../../../common/executiveTypes.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { applyTeamEffect } from "../meetings/apply.ts";
import { createFootballLeague } from "../testing/footballLeagueFixture.ts";
import { activePlanTerm, planTermFor } from "./plan.ts";

const SEASON = 2030;
const OTHER_TID = 1;

beforeAll(async () => {
	await createFootballLeague();
	const template = (await idb.cache.teamSeasons.indexGet(
		"teamSeasonsByTidSeason",
		[g.get("userTid"), g.get("season")],
	))!;
	for (let season = SEASON - 4; season <= SEASON; season++) {
		const { rid: _rid, ...row } = template;
		await idb.cache.teamSeasons.add({
			...row,
			tid: OTHER_TID,
			season,
			ownerPlan: undefined,
			ownerPlanTerm: undefined,
		});
	}
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

const rowOf = async (season: number) =>
	(await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		OTHER_TID,
		season,
	]))!;

const setRow = async (
	season: number,
	fields: { ownerPlan?: OwnerPlan; ownerPlanTerm?: OwnerPlanTerm },
) => {
	const row = await rowOf(season);
	delete row.ownerPlan;
	delete row.ownerPlanTerm;
	await idb.cache.teamSeasons.put({ ...row, ...fields });
};

const clearAll = async () => {
	for (let season = SEASON - 4; season <= SEASON; season++) {
		await setRow(season, {});
	}
};

describe("planTermFor", () => {
	test("before the regular season a plan covers that season", () => {
		assert.deepStrictEqual(planTermFor("contend", 2030, PHASE.PRESEASON), {
			direction: "contend",
			from: 2030,
			through: 2030,
		});
		assert.deepStrictEqual(planTermFor("rebuild", 2030, PHASE.PRESEASON), {
			direction: "rebuild",
			from: 2030,
			through: 2031,
		});
	});

	test("from the regular season on it starts with the next one", () => {
		for (const phase of [
			PHASE.REGULAR_SEASON,
			PHASE.PLAYOFFS,
			PHASE.DRAFT,
			PHASE.FREE_AGENCY,
		]) {
			const term = planTermFor("rebuild", 2030, phase);
			assert.strictEqual(term.from, 2031);
			assert.strictEqual(term.through, 2032);
		}
		assert.deepStrictEqual(planTermFor("contend", 2030, PHASE.DRAFT), {
			direction: "contend",
			from: 2031,
			through: 2031,
		});
	});

	test("the expansion draft phase before a preseason counts as before the season", () => {
		assert.strictEqual(
			planTermFor("contend", 2030, PHASE.EXPANSION_DRAFT).from,
			2030,
		);
	});
});

describe("activePlanTerm", () => {
	test("none when no plan was agreed", async () => {
		await clearAll();
		assert.isUndefined(await activePlanTerm(OTHER_TID, SEASON));
	});

	test("a term covers each of its seasons and no other", async () => {
		await clearAll();
		const term = planTermFor("rebuild", SEASON - 2, PHASE.DRAFT);
		await setRow(SEASON - 2, { ownerPlanTerm: term });
		assert.deepStrictEqual(await activePlanTerm(OTHER_TID, SEASON - 1), term);
		assert.deepStrictEqual(await activePlanTerm(OTHER_TID, SEASON), term);
		assert.isUndefined(await activePlanTerm(OTHER_TID, SEASON - 2));
		assert.isUndefined(await activePlanTerm(OTHER_TID, SEASON + 1));
	});

	test("the most recently agreed term that still covers the season wins", async () => {
		await clearAll();
		await setRow(SEASON - 1, {
			ownerPlanTerm: {
				direction: "rebuild",
				from: SEASON - 1,
				through: SEASON,
			},
		});
		const later: OwnerPlanTerm = {
			direction: "contend",
			from: SEASON,
			through: SEASON,
		};
		await setRow(SEASON, { ownerPlanTerm: later });
		assert.deepStrictEqual(await activePlanTerm(OTHER_TID, SEASON), later);
	});

	test("a term agreed for a later season does not hide an earlier one", async () => {
		await clearAll();
		const rebuild: OwnerPlanTerm = {
			direction: "rebuild",
			from: SEASON - 1,
			through: SEASON,
		};
		await setRow(SEASON - 1, { ownerPlanTerm: rebuild });
		await setRow(SEASON, {
			ownerPlanTerm: {
				direction: "contend",
				from: SEASON + 1,
				through: SEASON + 1,
			},
		});
		assert.deepStrictEqual(await activePlanTerm(OTHER_TID, SEASON), rebuild);
	});

	test("an old save's plan covers its own season and the next", async () => {
		await clearAll();
		await setRow(SEASON - 1, { ownerPlan: "rebuild" });
		assert.deepStrictEqual(await activePlanTerm(OTHER_TID, SEASON - 1), {
			direction: "rebuild",
			from: SEASON - 1,
			through: SEASON,
		});
		assert.strictEqual(
			(await activePlanTerm(OTHER_TID, SEASON))?.direction,
			"rebuild",
		);
		assert.isUndefined(await activePlanTerm(OTHER_TID, SEASON + 1));
	});

	test("a term wins over an old plan string on the same team", async () => {
		await clearAll();
		await setRow(SEASON - 1, { ownerPlan: "rebuild" });
		const term: OwnerPlanTerm = {
			direction: "contend",
			from: SEASON,
			through: SEASON,
		};
		await setRow(SEASON, { ownerPlanTerm: term });
		assert.deepStrictEqual(await activePlanTerm(OTHER_TID, SEASON), term);
	});
});

describe("recording a plan from a meeting", () => {
	test("writes a term on the current season row, not a plan string", async () => {
		const userTid = g.get("userTid");
		const row = (await idb.cache.teamSeasons.indexGet(
			"teamSeasonsByTidSeason",
			[userTid, g.get("season")],
		))!;
		delete row.ownerPlan;
		delete row.ownerPlanTerm;
		await idb.cache.teamSeasons.put(row);
		await applyTeamEffect({ kind: "plan", direction: "rebuild" });
		const written = (await idb.cache.teamSeasons.indexGet(
			"teamSeasonsByTidSeason",
			[userTid, g.get("season")],
		))!;
		assert.isUndefined(written.ownerPlan);
		assert.deepStrictEqual(
			written.ownerPlanTerm,
			planTermFor("rebuild", g.get("season"), g.get("phase")),
		);
	});
});
