import { makeSeededRandom } from "@fne/kernel";
import { assert, beforeAll, test } from "vitest";
import type { CollegeTeam } from "@fne/college";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import { resetG } from "../../../../test/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	matchRecruits,
	PLAN_POSITIONS,
	type PlanPosition,
	POSITION_PLAN,
	withSeededStream,
	type Recruit,
} from "@fne/college";
import { createPrograms } from "./programs.ts";
import { mean } from "../../../../test/harness/stats.ts";
import { generateCollegeClass } from "./recruitRows.ts";

const SEASON = 2030;
const SEEDS = [11, 12, 13, 14, 15];
const TOP_PROGRAMS = 40;
const MIN_PRESTIGE_CORRELATION = 0.5;
const MAX_PRESTIGE_CORRELATION = 0.9;
const MIN_HOME_STATE_FACTOR = 1.5;
const THIRDS = 3;

type Slots = Record<PlanPosition, number>;
type World = {
	teams: CollegeTeam[];
	recruits: Recruit[];
	slots: Map<number, Slots>;
	classes: Map<number, Recruit[]>;
};

let bioInfo: PlayerBioInfoProcessed;
let worlds: World[];

// A class of about a quarter of the roster, with one kicker or one punter
const classSlots = (ctid: number): Slots => ({
	QB: 1,
	RB: 1,
	WR: 2,
	TE: 1,
	OL: 3,
	DL: 2,
	LB: 2,
	CB: 1,
	S: 1,
	K: ctid % 2,
	P: (ctid + 1) % 2,
});

const totalSlots = (slots: Map<number, Slots>) =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [
			pos,
			[...slots.values()].reduce((sum, team) => sum + team[pos], 0),
		]),
	) as typeof POSITION_PLAN;

const fromState = (recruit: Recruit, state: string) => {
	recruit.row.born.loc = `${state}, USA`;
};

const buildWorld = (seed: number): World =>
	withSeededStream(seed, (rng) => {
		const teams = createPrograms(rng, SEASON, bioInfo);
		const slots = new Map(teams.map((t) => [t.ctid, classSlots(t.ctid)]));
		const recruits = generateCollegeClass(
			rng,
			totalSlots(slots),
			SEASON,
			bioInfo,
		);
		recruits.forEach((recruit, i) => {
			fromState(recruit, teams[(i * 7) % teams.length]!.state);
		});
		const classes = matchRecruits(rng, recruits, teams, slots);
		return { teams, recruits, slots, classes };
	});

const ranks = (values: number[]) => {
	const order = values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!);
	const result = Array.from<number>({ length: values.length });
	order.forEach((index, rank) => {
		result[index] = rank;
	});
	return result;
};

const correlation = (a: number[], b: number[]) => {
	const [ma, mb] = [mean(a), mean(b)];
	const cov = a.reduce((sum, value, i) => sum + (value - ma) * (b[i]! - mb), 0);
	const spread = (values: number[], m: number) =>
		Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0));
	return cov / (spread(a, ma) * spread(b, mb));
};

const grades = (recruits: Recruit[], positions: PlanPosition[]) =>
	recruits.filter((r) => positions.includes(r.pos)).map((r) => r.grade);

// Mean grade of passers at air raid programs minus the same at power run programs, inside one third of the prestige order
const passerGap = (world: World, third: number) => {
	const ranked = [...world.teams].sort((a, b) => b.prestige - a.prestige);
	const size = Math.ceil(ranked.length / THIRDS);
	const tier = ranked.slice(third * size, (third + 1) * size);
	const passers = (family: string) =>
		tier
			.filter((team) => team.regime.family === family)
			.flatMap((team) => grades(world.classes.get(team.ctid)!, ["QB", "WR"]));
	return mean(passers("airRaid")) - mean(passers("powerRun"));
};

beforeAll(async () => {
	resetG();
	bioInfo = await loadNames();
	worlds = SEEDS.map(buildWorld);
});

test("every recruit is placed exactly once", () => {
	for (const { recruits, classes } of worlds) {
		const placed = [...classes.values()].flat();
		assert.strictEqual(placed.length, recruits.length);
		assert.strictEqual(new Set(placed).size, recruits.length);
	}
});

test("no program gets more players at a position than it had open", () => {
	for (const { teams, slots, classes } of worlds) {
		for (const team of teams) {
			for (const pos of PLAN_POSITIONS) {
				const got = classes.get(team.ctid)!.filter((r) => r.pos === pos);
				assert.isAtMost(got.length, slots.get(team.ctid)![pos]);
			}
		}
	}
});

test("a placed recruit carries his program on the row", () => {
	const { teams, classes } = worlds[0]!;
	for (const team of teams) {
		for (const recruit of classes.get(team.ctid)!) {
			assert.strictEqual(recruit.row.college, team.name);
			assert.strictEqual(recruit.row.collegeCareer!.ctid, team.ctid);
		}
	}
});

test("the open slots handed in are left as they were", () => {
	const { slots } = worlds[0]!;
	assert.deepStrictEqual(slots.get(0), classSlots(0));
});

test("better programs sign better classes, with exceptions", () => {
	for (const { teams, classes } of worlds) {
		const prestige = teams.map((team) => team.prestige);
		const classGrade = teams.map((team) =>
			mean(classes.get(team.ctid)!.map((r) => r.grade)),
		);
		const rho = correlation(ranks(prestige), ranks(classGrade));
		assert.isAtLeast(rho, MIN_PRESTIGE_CORRELATION);
		assert.isAtMost(rho, MAX_PRESTIGE_CORRELATION);
	}
});

test("a five-star recruit sometimes signs outside the top 40 programs", () => {
	const outside = worlds.flatMap(({ teams, classes }) => {
		const ranked = [...teams].sort((a, b) => b.prestige - a.prestige);
		return ranked
			.slice(TOP_PROGRAMS)
			.flatMap((team) => classes.get(team.ctid)!)
			.filter((recruit) => recruit.stars === 5);
	});
	assert.isAtLeast(outside.length, 1);
});

test("air raid programs sign better passers than power run programs of the same tier", () => {
	const gaps = worlds.flatMap((world) =>
		Array.from({ length: THIRDS }, (_, third) => passerGap(world, third)),
	);
	assert.isAbove(mean(gaps.filter((gap) => !Number.isNaN(gap))), 0);
});

test("a recruit stays in his state more often than chance", () => {
	const { teams, recruits, classes, slots } = worlds[0]!;
	const stateOf = new Map(teams.map((team) => [team.ctid, team.state]));
	const home = (recruit: Recruit) => recruit.row.born.loc.split(",")[0]!;
	const stayed = [...classes].flatMap(([ctid, signed]) =>
		signed.filter((recruit) => home(recruit) === stateOf.get(ctid)),
	).length;
	const slotsIn = (state: string, pos: PlanPosition) =>
		teams
			.filter((team) => team.state === state)
			.reduce((sum, team) => sum + slots.get(team.ctid)![pos], 0);
	const byChance = recruits.reduce((sum, recruit) => {
		const all = recruits.filter((other) => other.pos === recruit.pos).length;
		return sum + slotsIn(home(recruit), recruit.pos) / all;
	}, 0);
	assert.isAtLeast(stayed / byChance, MIN_HOME_STATE_FACTOR);
});

test("the same seed gives the same classes", () => {
	const again = buildWorld(SEEDS[0]!);
	const signed = (world: World) =>
		[...world.classes].map(([ctid, recruits]) => [
			ctid,
			recruits.map((r) => world.recruits.indexOf(r)),
		]);
	assert.deepStrictEqual(signed(again), signed(worlds[0]!));
});

test("a recruit with no open slot anywhere is an error", () => {
	const { teams, recruits } = worlds[0]!;
	const none = new Map(
		teams.map((team) => [
			team.ctid,
			Object.fromEntries(PLAN_POSITIONS.map((pos) => [pos, 0])) as Slots,
		]),
	);
	assert.throws(
		() => matchRecruits(makeSeededRandom(1), recruits.slice(0, 1), teams, none),
		/open slot/i,
	);
});
