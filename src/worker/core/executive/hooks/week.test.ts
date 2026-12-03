import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import {
	lastSeasonOf,
	MAX_GAME_WEEK,
	OFFSEASON_WEEK,
	weekIndexOf,
	weekOf,
} from "./week.ts";

describe("weekOf", () => {
	test("the preseason is week 0 whatever the games played", () => {
		assert.strictEqual(weekOf(PHASE.PRESEASON, 0), 0);
		assert.strictEqual(weekOf(PHASE.PRESEASON, 5), 0);
	});

	test("in season the week is the games played", () => {
		assert.strictEqual(weekOf(PHASE.REGULAR_SEASON, 7), 7);
		assert.strictEqual(weekOf(PHASE.AFTER_TRADE_DEADLINE, 12), 12);
		assert.strictEqual(weekOf(PHASE.PLAYOFFS, 18), 18);
	});

	test("games are capped at 19", () => {
		assert.strictEqual(weekOf(PHASE.PLAYOFFS, 25), MAX_GAME_WEEK);
	});

	test("each offseason phase has its own fixed week", () => {
		assert.strictEqual(weekOf(PHASE.DRAFT_LOTTERY, 17), 21);
		assert.strictEqual(weekOf(PHASE.DRAFT, 17), 22);
		assert.strictEqual(weekOf(PHASE.AFTER_DRAFT, 17), 23);
		assert.strictEqual(weekOf(PHASE.RESIGN_PLAYERS, 17), 24);
		assert.strictEqual(weekOf(PHASE.FREE_AGENCY, 17), 25);
		assert.strictEqual(Object.keys(OFFSEASON_WEEK).length, 5);
	});

	test("expansion and fantasy drafts count as week 0", () => {
		assert.strictEqual(weekOf(PHASE.EXPANSION_DRAFT, 0), 0);
		assert.strictEqual(weekOf(PHASE.FANTASY_DRAFT, 0), 0);
	});
});

test("weekIndexOf joins the season and the week", () => {
	assert.strictEqual(weekIndexOf(2030, 7), 203007);
});

describe("lastSeasonOf", () => {
	test("before the draft lottery the last season is the previous one", () => {
		assert.strictEqual(lastSeasonOf(2030, PHASE.PRESEASON), 2029);
		assert.strictEqual(lastSeasonOf(2030, PHASE.REGULAR_SEASON), 2029);
		assert.strictEqual(lastSeasonOf(2030, PHASE.PLAYOFFS), 2029);
	});

	test("from the draft lottery on it is the current season", () => {
		assert.strictEqual(lastSeasonOf(2030, PHASE.DRAFT_LOTTERY), 2030);
		assert.strictEqual(lastSeasonOf(2030, PHASE.FREE_AGENCY), 2030);
	});
});
