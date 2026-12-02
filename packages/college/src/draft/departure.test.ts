import { assert, test } from "vitest";
import type { CollegeCareer, CollegePlayer } from "../types.ts";
import {
	advisoryOf,
	declareLogOdds,
	declares,
	type DeclareFacts,
	eligibleEarly,
	leavesNow,
	outlookOf,
	uniformFor,
} from "./departure.ts";

const SEASON = 2030;
const SEED = 77;
const TEAMS = 32;
const MANY = 5000;

const career = (rest: Partial<CollegeCareer>): CollegeCareer => ({
	ctid: 0,
	intakeSeason: SEASON,
	seasonsPlayed: 0,
	redshirted: false,
	stars: 3,
	transfers: [],
	seasons: [],
	awards: [],
	...rest,
});

const player = (rest: Partial<CollegeCareer>) =>
	({ pid: 1, collegeCareer: career(rest) }) as CollegePlayer;

const FACTS: DeclareFacts = {
	advisory: "second",
	crowding: 0,
	hurt: false,
	starts: true,
	programStrength: 0.5,
	age: 21,
	yearsLeft: 1,
};

const pids = Array.from({ length: MANY }, (_, i) => i + 1);

const shareDeclaring = (facts: DeclareFacts) =>
	pids.filter((pid) =>
		declares(declareLogOdds(facts), uniformFor(SEED, SEASON, pid, "declare")),
	).length / MANY;

test("a player leaves on his own after his fourth played season", () => {
	assert.isTrue(leavesNow(player({ seasonsPlayed: 3 }), SEASON));
	assert.isFalse(leavesNow(player({ seasonsPlayed: 2 }), SEASON));
	const redshirting = { redshirted: true, intakeSeason: SEASON };
	assert.isFalse(
		leavesNow(player({ ...redshirting, seasonsPlayed: 3 }), SEASON),
	);
});

test("a player may leave early three seasons after his intake, and not sooner", () => {
	const third = { intakeSeason: SEASON - 2, seasonsPlayed: 2 };
	assert.isTrue(eligibleEarly(player(third), SEASON));
	const second = { intakeSeason: SEASON - 1, seasonsPlayed: 1 };
	assert.isFalse(eligibleEarly(player(second), SEASON));
	const redshirt = {
		intakeSeason: SEASON - 2,
		seasonsPlayed: 1,
		redshirted: true,
	};
	assert.isTrue(eligibleEarly(player(redshirt), SEASON));
});

test("a player who leaves on his own is not an early entrant", () => {
	const senior = { intakeSeason: SEASON - 3, seasonsPlayed: 3 };
	assert.isFalse(eligibleEarly(player(senior), SEASON));
});

test("the advisory grade follows the rank among draftable players", () => {
	assert.strictEqual(advisoryOf(1, TEAMS), "first");
	assert.strictEqual(advisoryOf(TEAMS, TEAMS), "first");
	assert.strictEqual(advisoryOf(TEAMS + 1, TEAMS), "second");
	assert.strictEqual(advisoryOf(2 * TEAMS, TEAMS), "second");
	assert.strictEqual(advisoryOf(2 * TEAMS + 1, TEAMS), "stay");
});

test("a first round grade declares far more often than a grade to stay", () => {
	const first = shareDeclaring({ ...FACTS, advisory: "first" });
	const stay = shareDeclaring({ ...FACTS, advisory: "stay" });
	assert.isAbove(first, 0.75);
	assert.isBelow(stay, 0.25);
});

test("an injury, a seat on the bench, a crowded position and a strong program each keep a player in school", () => {
	const base = declareLogOdds(FACTS);
	assert.isBelow(declareLogOdds({ ...FACTS, hurt: true }), base);
	assert.isBelow(declareLogOdds({ ...FACTS, starts: false }), base);
	assert.isBelow(declareLogOdds({ ...FACTS, crowding: 1 }), base);
	assert.isBelow(declareLogOdds({ ...FACTS, programStrength: 0.9 }), base);
});

test("an older player and one with a single year left lean toward leaving", () => {
	const base = declareLogOdds(FACTS);
	assert.isAbove(declareLogOdds({ ...FACTS, age: 22 }), base);
	assert.isBelow(declareLogOdds({ ...FACTS, yearsLeft: 2 }), base);
});

test("the draw of a player is his own, whatever else is drawn", () => {
	const u = uniformFor(SEED, SEASON, 12, "declare");
	assert.strictEqual(uniformFor(SEED, SEASON, 12, "declare"), u);
	assert.notStrictEqual(uniformFor(SEED, SEASON, 13, "declare"), u);
	assert.notStrictEqual(uniformFor(SEED, SEASON, 12, "outlook"), u);
	assert.notStrictEqual(uniformFor(SEED, SEASON + 1, 12, "declare"), u);
	const mean =
		pids.reduce((sum, pid) => sum + uniformFor(SEED, SEASON, pid, "x"), 0) /
		MANY;
	assert.closeTo(mean, 0.5, 0.02);
	assert.isTrue(pids.every((pid) => uniformFor(SEED, SEASON, pid, "x") < 1));
});

test("the public outlook reads the decision better than chance and well short of certainty", () => {
	const ODDS = [-2.5, -1, 0, 1, 2.5];
	let agree = 0;
	let judged = 0;
	for (const pid of pids) {
		const logOdds = ODDS[pid % ODDS.length]!;
		const decision = declares(
			logOdds,
			uniformFor(SEED, SEASON, pid, "declare"),
		);
		const outlook = outlookOf(
			logOdds,
			uniformFor(SEED, SEASON, pid, "outlook"),
		);
		if (outlook === "undecided") {
			continue;
		}
		judged += 1;
		agree += (outlook === "declare") === decision ? 1 : 0;
	}
	assert.isAbove(judged, MANY / 4);
	assert.isAbove(agree / judged, 0.65);
	assert.isBelow(agree / judged, 0.95);
});

test("sure odds read as a sure outlook", () => {
	const u = uniformFor(SEED, SEASON, 5, "outlook");
	assert.strictEqual(outlookOf(8, u), "declare");
	assert.strictEqual(outlookOf(-8, u), "return");
});
