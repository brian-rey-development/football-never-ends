import { assert, beforeAll, test } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import { resetG, seedMathRandom } from "../../../../test/helpers.ts";
import { defaultInjuries } from "../../../util/defaultInjuries.ts";
import g from "../../../util/g.ts";
import {
	type RosterPlayer,
	STARTERS,
	advanceInjuries,
	drawInjury,
	type SeasonInjury,
	weekDepth,
	PLAN_POSITIONS,
	type PlanPosition,
	POSITION_PLAN,
	withSeededStream,
} from "@fne/college";
import playerInjury from "../../player/injury.ts";
const DRAWS = 2000;
const LONG_GAMES = 4;
const TOLERANCE = 0.1;
const LASTING_MIN_GAMES = 9;
const OUT_OF_POSITION = 20;

const member = (
	pid: number,
	pos: PlanPosition,
	rating: number,
): RosterPlayer => ({
	pid,
	ctid: 0,
	pos,
	rating,
	seasonsPlayed: 1,
	redshirted: false,
	intakeSeason: 2030,
});

// A full roster on the position plan, the best player of each position first
const roster = () => {
	let pid = 0;
	return PLAN_POSITIONS.flatMap((pos) =>
		Array.from({ length: POSITION_PLAN[pos] }, (_, i) =>
			member(pid++, pos, 60 - i),
		),
	);
};

const hurt = (pid: number, gamesRemaining: number): SeasonInjury => ({
	pid,
	type: "Sprained Ankle",
	gamesRemaining,
});

const starterAt = (players: RosterPlayer[], pos: PlanPosition) =>
	players.find((p) => p.pos === pos)!.pid;

beforeAll(() => {
	resetG();
});

test("an injured starter is absent from the depth chart and back after his games", () => {
	const players = roster();
	const qb = starterAt(players, "QB");
	let active = [hurt(qb, 2)];
	assert.notInclude(weekDepth(players, active).QB, qb);
	active = advanceInjuries(active);
	assert.notInclude(weekDepth(players, active).QB, qb);
	active = advanceInjuries(active);
	assert.deepStrictEqual(active, []);
	assert.strictEqual(weekDepth(players, active).QB[0], qb);
});

test("with nobody hurt the week's depth chart is the roster's own", () => {
	const depth = weekDepth(roster(), []);
	for (const pos of PLAN_POSITIONS) {
		assert.strictEqual(depth[pos].length, POSITION_PLAN[pos]);
	}
});

test("a program whose only kicker is hurt kicks with its punter, who still punts", () => {
	const players = roster();
	const [k, p] = [starterAt(players, "K"), starterAt(players, "P")];
	const depth = weekDepth(players, [hurt(k, 3)]);
	assert.deepStrictEqual(depth.K, [p]);
	assert.deepStrictEqual(depth.P, [p]);
});

test("a program whose only punter is hurt punts with its kicker", () => {
	const players = roster();
	const [k, p] = [starterAt(players, "K"), starterAt(players, "P")];
	const depth = weekDepth(players, [hurt(p, 3)]);
	assert.deepStrictEqual(depth.P, [k]);
	assert.deepStrictEqual(depth.K, [k]);
});

test("with kicker and punter both hurt somebody still kicks and punts, and no starter is lost elsewhere", () => {
	const players = roster();
	const [k, p] = [starterAt(players, "K"), starterAt(players, "P")];
	const depth = weekDepth(players, [hurt(k, 3), hurt(p, 3)]);
	assert.lengthOf(depth.K, 1);
	assert.lengthOf(depth.P, 1);
	for (const pos of PLAN_POSITIONS) {
		assert.isAtLeast(depth[pos].length, STARTERS[pos], pos);
	}
});

test("a player borrowed by another position is ranked there by how he plays it", () => {
	const players = roster().map((p) => ({
		...p,
		ovrs: {
			[p.pos]: p.rating,
			WR: p.pos === "WR" ? p.rating : OUT_OF_POSITION,
		},
	}));
	const receivers = players.filter((p) => p.pos === "WR").map((p) => p.pid);
	const [kept, hurtOnes] = [receivers.slice(-2), receivers.slice(0, -2)];
	const depth = weekDepth(
		players,
		hurtOnes.map((pid) => hurt(pid, 3)),
	);
	assert.deepStrictEqual(depth.WR.slice(0, 2), kept);
	const borrowed = players.find((p) => p.pid === depth.WR[2])!;
	assert.notStrictEqual(borrowed.pos, "WR");
	assert.isAbove(
		borrowed.rating,
		players.find((p) => p.pid === kept[0])!.rating,
	);
});

test("the draws follow the pro rule for type and length", () => {
	const college = Array.from({ length: DRAWS }, (_, seed) =>
		withSeededStream(seed, (rng) => drawInjury(rng, seed, defaultInjuries)),
	);
	const pro = Array.from({ length: DRAWS }, (_, seed) => {
		const restore = seedMathRandom(seed);
		try {
			return playerInjury(DEFAULT_LEVEL);
		} finally {
			restore();
		}
	});
	const mean = (rows: { gamesRemaining: number }[]) =>
		rows.reduce((sum, row) => sum + row.gamesRemaining, 0) / rows.length;
	const long = (rows: { gamesRemaining: number }[]) =>
		rows.filter((row) => row.gamesRemaining >= LONG_GAMES).length / rows.length;
	assert.approximately(mean(college), mean(pro), TOLERANCE * mean(pro));
	assert.approximately(long(college), long(pro), TOLERANCE * long(pro));
	assert.isAbove(long(pro), 0);
});

test("the user's own injury list does not reach college", () => {
	const before = withSeededStream(1, (rng) =>
		drawInjury(rng, 1, defaultInjuries),
	);
	g.setWithoutSavingToDB("injuries", [
		{ name: "Made up", frequency: 1, games: 40 },
	]);
	try {
		assert.deepStrictEqual(
			withSeededStream(1, (rng) => drawInjury(rng, 1, defaultInjuries)),
			before,
		);
	} finally {
		g.setWithoutSavingToDB("injuries", undefined);
	}
});

test("only a long injury can cost a player part of his athleticism, and some do", () => {
	const draws = Array.from({ length: DRAWS * 5 }, (_, seed) =>
		withSeededStream(seed, (rng) => drawInjury(rng, seed, defaultInjuries)),
	);
	const lasting = draws.filter((injury) => injury.ratingLoss);
	assert.isAbove(lasting.length, 0);
	for (const injury of lasting) {
		assert.isAtLeast(injury.gamesRemaining, LASTING_MIN_GAMES);
		const losses = Object.values(injury.ratingLoss!);
		assert.isTrue(losses.every((loss) => loss >= 1 && loss <= 20));
	}
});

const pidsOf = (depth: Record<PlanPosition, number[]>) =>
	PLAN_POSITIONS.flatMap((pos) => depth[pos]);

test("a player who is held out is on no depth chart while the roster has enough healthy players", () => {
	const players = roster();
	const held = new Set([
		starterAt(players, "QB") + 1,
		starterAt(players, "WR") + POSITION_PLAN.WR - 1,
	]);
	const listed = pidsOf(weekDepth(players, [], held));
	for (const pid of held) {
		assert.notInclude(listed, pid);
	}
	assert.lengthOf(listed, players.length - held.size);
});

test("a roster short of healthy players plays the ones it held out", () => {
	const players = roster();
	const held = new Set(players.slice(0, 10).map((p) => p.pid));
	const out = players.slice(10, 10 + 20).map((p) => hurt(p.pid, 2));
	const listed = pidsOf(weekDepth(players, out, held));
	for (const pid of held) {
		assert.include(listed, pid);
	}
	assert.lengthOf(listed, players.length - out.length);
});

test("an injured player who is held out still does not play", () => {
	const players = roster();
	const held = new Set(players.slice(0, 10).map((p) => p.pid));
	const out = players.slice(5, 5 + 25).map((p) => hurt(p.pid, 2));
	const listed = pidsOf(weekDepth(players, out, held));
	for (const injury of out) {
		assert.notInclude(listed, injury.pid);
	}
});
