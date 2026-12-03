import { makeSeededRandom } from "@fne/kernel";
import { assert, beforeAll, test } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import type { CollegeTeam } from "@fne/college";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import { resetG } from "../../../../test/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	CONFERENCES,
	FAMILY_KEYS,
	withSeededStream,
	driftPrestige,
	groupOf,
	POSITION_GROUPS,
	updateRegime,
} from "@fne/college";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { createPrograms } from "./programs.ts";
import { mean } from "../../../../test/harness/stats.ts";
import { coachNamer } from "./coachNames.ts";

const SEASON = 2026;
const SEED = 31;
const OTHER_SEED = 32;
const MAX_COACHING_LEVEL = 2 * DEFAULT_LEVEL - 1;
const TIER = 20;
const MIN_TIER_GAP = 8;
const FAMILY_TOLERANCE = 0.1;
const MIN_EMPHASIS = 0.85;
const MAX_EMPHASIS = 1.15;
const UNKNOWN_SCHOOL = {
	name: "Nowhere Tech",
	abbrev: "NWT",
	conference: "MAC",
	division: "East",
	state: "Ohio",
};

let bioInfo: PlayerBioInfoProcessed;

const build = (seed: number, seeds = PROGRAMS) =>
	withSeededStream(seed, (rng) => createPrograms(rng, SEASON, bioInfo, seeds));

const byPrestige = (teams: CollegeTeam[]) =>
	[...teams].sort((a, b) => b.prestige - a.prestige);

const isLevel = (value: number) =>
	Number.isInteger(value) && value >= 1 && value <= MAX_COACHING_LEVEL;

beforeAll(async () => {
	resetG();
	bioInfo = await loadNames();
});

test("there are 130 teams numbered in data order", () => {
	const teams = build(SEED);
	assert.strictEqual(teams.length, PROGRAMS.length);
	teams.forEach((team, i) => {
		assert.strictEqual(team.ctid, i);
		assert.strictEqual(team.name, PROGRAMS[i]!.name);
		assert.strictEqual(team.regime.startSeason, SEASON);
	});
});

test("the same seed gives the same teams, and another seed other regimes", () => {
	assert.deepStrictEqual(build(SEED), build(SEED));
	const first = build(SEED).map((team) => team.regime);
	const second = build(OTHER_SEED).map((team) => team.regime);
	assert.notDeepEqual(first, second);
});

test("prestige runs from 0 to 100, and the heaviest name has 100", () => {
	const teams = build(SEED);
	const prestige = teams.map((team) => team.prestige);
	assert.strictEqual(Math.min(...prestige), 0);
	assert.strictEqual(Math.max(...prestige), 100);
	assert.strictEqual(byPrestige(teams)[0]!.name, "Notre Dame");
});

test("a school with no weight in the default list gets the bottom prestige", () => {
	const teams = build(SEED, [...PROGRAMS, UNKNOWN_SCHOOL]);
	const unknown = teams.at(-1)!;
	assert.strictEqual(unknown.name, UNKNOWN_SCHOOL.name);
	assert.strictEqual(unknown.prestige, 0);
	assert.isTrue(isLevel(unknown.coachingLevel));
});

test("better programs have better staffs, on average", () => {
	const ranked = byPrestige(build(SEED));
	const top = mean(ranked.slice(0, TIER).map((team) => team.coachingLevel));
	const bottom = mean(ranked.slice(-TIER).map((team) => team.coachingLevel));
	assert.isAtLeast(top - bottom, MIN_TIER_GAP);
});

test("every coaching and development level is an integer on the pro scale", () => {
	for (const team of build(SEED)) {
		assert.isTrue(isLevel(team.coachingLevel), team.name);
		for (const group of POSITION_GROUPS) {
			assert.isTrue(isLevel(team.regime.devLevels[group]), team.name);
		}
	}
});

test("recruiting emphasis stays between 0.85 and 1.15", () => {
	for (const team of build(SEED)) {
		for (const group of POSITION_GROUPS) {
			assert.isAtLeast(team.regime.emphasis[group], MIN_EMPHASIS);
			assert.isAtMost(team.regime.emphasis[group], MAX_EMPHASIS);
		}
	}
});

test("families follow the conference priors", () => {
	const teams = build(SEED);
	for (const family of FAMILY_KEYS) {
		const share =
			teams.filter((team) => team.regime.family === family).length /
			teams.length;
		const prior = mean(CONFERENCES.map((c) => c.familyPrior[family]));
		assert.closeTo(share, prior, FAMILY_TOLERANCE, family);
	}
});

test("a head coach has a first and a last name", () => {
	for (const team of build(SEED)) {
		assert.match(team.regime.coach, /^\S+ \S.*$/);
	}
});

test("every position belongs to a group", () => {
	assert.strictEqual(groupOf("QB"), "QB");
	assert.strictEqual(groupOf("TE"), "skill");
	assert.strictEqual(groupOf("OL"), "OL");
	assert.strictEqual(groupOf("DL"), "DL");
	assert.strictEqual(groupOf("LB"), "LB");
	assert.strictEqual(groupOf("S"), "DB");
	assert.strictEqual(groupOf("P"), "ST");
});

test("regimes and prestige do not change before results exist", () => {
	const [team] = build(SEED);
	assert.deepStrictEqual(team!.history, []);
	const rng = makeSeededRandom(SEED);
	assert.strictEqual(
		updateRegime(rng, team!, SEASON, coachNamer(bioInfo, rng)),
		team,
	);
	assert.strictEqual(driftPrestige(team!, SEASON), team);
});
