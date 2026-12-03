import { assert, beforeEach, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { makeCollegeRow } from "../../../test/collegeFixtures.ts";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import shouldRetire from "./shouldRetire.ts";

const SEASON = 2030;
const ROOKIE_AGE = 22;

const fromCollege = (overrides: Partial<Player> = {}): Player =>
	({
		...makeCollegeRow(SEASON - 4),
		pid: 1,
		tid: PLAYER.FREE_AGENT,
		born: { year: SEASON - ROOKIE_AGE, loc: "" },
		draft: { ...makeCollegeRow(SEASON).draft, year: SEASON - 1 },
		stats: [],
		...overrides,
	}) as Player;

beforeEach(() => {
	resetG();
	g.setWithoutSavingToDB("season", SEASON);
});

test("a college player nobody signed for a whole season leaves football", () => {
	assert.isTrue(shouldRetire(fromCollege()));
});

test("he stays through the season after his own draft", () => {
	const p = fromCollege();
	p.draft.year = SEASON;
	assert.isFalse(shouldRetire(p));
});

test("a college player who was on a roster waits like any other young free agent", () => {
	const p = fromCollege({ stats: [{ season: SEASON - 1 }] as Player["stats"] });
	assert.isFalse(shouldRetire(p));
});

test("a young free agent with no college record waits as before", () => {
	const { collegeCareer: _career, ...p } = fromCollege();
	assert.isFalse(shouldRetire(p as Player));
});

test("a college player under contract is not retired by this rule", () => {
	assert.isFalse(shouldRetire(fromCollege({ tid: 0 })));
});
