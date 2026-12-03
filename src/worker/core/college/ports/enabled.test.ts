import { afterEach, assert, beforeEach, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { classComesFromCollege } from "../draft/fromCollege.ts";
import g from "../../../util/g.ts";
import { currentSeason } from "./enabled.ts";

const SEASON = 2031;
const OFFSEASON_PHASES = [
	PHASE.DRAFT_LOTTERY,
	PHASE.DRAFT,
	PHASE.AFTER_DRAFT,
	PHASE.RESIGN_PLAYERS,
	PHASE.FREE_AGENCY,
];
const SEASON_PHASES = [PHASE.PRESEASON, PHASE.REGULAR_SEASON, PHASE.PLAYOFFS];
const PAUSES = [PHASE.EXPANSION_DRAFT, PHASE.FANTASY_DRAFT];

const during = (phase: Phase, nextPhase?: Phase) => {
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", phase);
	g.setWithoutSavingToDB("nextPhase", nextPhase);
};

beforeEach(() => {
	g.setWithoutSavingToDB("collegeLeague", true);
});

afterEach(() => {
	g.setWithoutSavingToDB("nextPhase", undefined);
});

test("an expansion or fantasy draft is read as the phase it interrupted, for the college season", () => {
	for (const pause of PAUSES) {
		for (const phase of OFFSEASON_PHASES) {
			during(pause, phase);
			assert.strictEqual(currentSeason(), SEASON + 1, `${pause} in ${phase}`);
		}
		for (const phase of SEASON_PHASES) {
			during(pause, phase);
			assert.strictEqual(currentSeason(), SEASON, `${pause} in ${phase}`);
		}
	}
});

test("an expansion or fantasy draft in the offseason leaves the class of this year to the pro league", () => {
	for (const pause of PAUSES) {
		for (const phase of OFFSEASON_PHASES) {
			during(pause, phase);
			assert.isFalse(classComesFromCollege(SEASON), `${pause} in ${phase}`);
			assert.isTrue(classComesFromCollege(SEASON + 1), `${pause} in ${phase}`);
		}
	}
});

test("an expansion or fantasy draft before the playoffs leaves this year's class to college", () => {
	for (const pause of PAUSES) {
		for (const phase of SEASON_PHASES) {
			during(pause, phase);
			assert.isTrue(classComesFromCollege(SEASON), `${pause} in ${phase}`);
		}
	}
});

test("without a draft in the way the phase itself decides", () => {
	during(PHASE.PLAYOFFS);
	assert.isTrue(classComesFromCollege(SEASON));
	assert.strictEqual(currentSeason(), SEASON);
	during(PHASE.DRAFT);
	assert.isFalse(classComesFromCollege(SEASON));
	assert.strictEqual(currentSeason(), SEASON + 1);
});
