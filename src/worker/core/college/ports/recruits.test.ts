import { assert, beforeAll, test } from "vitest";
import { isCollegePlayer } from "../../../../common/isCollegePlayer.ts";
import type {
	PlayerBioInfoProcessed,
	PlayerWithoutKey,
} from "../../../../common/types/player.ts";
import { resetG } from "../../../../test/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	PLAN_POSITIONS,
	POSITION_PLAN,
	ROSTER_SIZE,
	withSeededStream,
	type Recruit,
	RECRUIT_RATING_SHIFT,
} from "@fne/college";
import { mean as meanOf } from "../../../../test/harness/stats.ts";
import { generateCollegeClass } from "./recruitRows.ts";

const SEASON = 2031;
const SEED = 5;
const PROGRAMS = 30;
const CLASS_SIZE = PROGRAMS * ROSTER_SIZE;
const STAR_SHARES = { 5: 0.02, 4: 0.13, 3: 0.45 } as const;
const MIN_CORRELATION = 0.6;
const MAX_CORRELATION = 0.95;

const quota = () =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [pos, POSITION_PLAN[pos] * PROGRAMS]),
	) as typeof POSITION_PLAN;

let bioInfo: PlayerBioInfoProcessed;
let recruits: Recruit<PlayerWithoutKey>[];

const build = (seed: number) =>
	withSeededStream(seed, (rng) =>
		generateCollegeClass(rng, quota(), SEASON, bioInfo),
	);

const ranks = (values: number[]) => {
	const order = values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!);
	const result = Array.from<number>({ length: values.length });
	order.forEach((index, rank) => {
		result[index] = rank;
	});
	return result;
};

const correlation = (a: number[], b: number[]) => {
	const mean = (values: number[]) =>
		values.reduce((sum, value) => sum + value, 0) / values.length;
	const [ma, mb] = [mean(a), mean(b)];
	const cov = a.reduce((sum, value, i) => sum + (value - ma) * (b[i]! - mb), 0);
	const spread = (values: number[], m: number) =>
		Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0));
	return cov / (spread(a, ma) * spread(b, mb));
};

beforeAll(async () => {
	resetG();
	bioInfo = await loadNames();
	recruits = build(SEED);
});

test("the position plan fills a roster of 55", () => {
	const total = PLAN_POSITIONS.reduce(
		(sum, pos) => sum + POSITION_PLAN[pos],
		0,
	);
	assert.strictEqual(total, ROSTER_SIZE);
});

test("the class matches the quota at every position", () => {
	assert.strictEqual(recruits.length, CLASS_SIZE);
	for (const pos of PLAN_POSITIONS) {
		const count = recruits.filter((recruit) => recruit.pos === pos).length;
		assert.strictEqual(count, POSITION_PLAN[pos] * PROGRAMS, pos);
	}
});

test("a recruit plays the position he rates best at", () => {
	for (const { row, pos } of recruits) {
		assert.strictEqual(row.ratings.at(-1)!.pos, pos);
		assert.isDefined(row.ratings.at(-1)!.ovrs);
		assert.isDefined(row.ratings.at(-1)!.pots);
	}
});

test("recruits are 17 to 20 in their first season, and nearly all of them 18 or 19", () => {
	const ages = recruits.map(({ row }) => SEASON - row.born.year);
	const shareOf = (age: number) =>
		ages.filter((a) => a === age).length / ages.length;
	for (const { row } of recruits) {
		assert.strictEqual(row.ratings.at(-1)!.season, SEASON);
	}
	assert.sameMembers([...new Set(ages)], [17, 18, 19, 20]);
	assert.isAbove(shareOf(18) + shareOf(19), 0.8);
	assert.isBelow(shareOf(17), 0.1);
	assert.isBelow(shareOf(20), 0.1);
});

test("stars follow the rank of the grade inside the class", () => {
	for (const [stars, share] of Object.entries(STAR_SHARES)) {
		const count = recruits.filter((r) => r.stars === Number(stars)).length;
		assert.closeTo(count, share * CLASS_SIZE, 1, `${stars} stars`);
	}
	const fiveStars = recruits.filter((r) => r.stars === 5);
	const best = Math.min(...fiveStars.map((r) => r.grade));
	const rest = recruits.filter((r) => r.stars < 5);
	assert.isAtLeast(best, Math.max(...rest.map((r) => r.grade)));
});

test("grades inform about potential without revealing it", () => {
	const grades = recruits.map((r) => r.grade);
	const pots = recruits.map((r) => r.row.ratings.at(-1)!.pot);
	const rho = correlation(ranks(grades), ranks(pots));
	assert.isAtLeast(rho, MIN_CORRELATION);
	assert.isAtMost(rho, MAX_CORRELATION);
});

test("every recruit is a college row with a career that has not started", () => {
	for (const { row, stars } of recruits) {
		assert.isTrue(isCollegePlayer(row));
		assert.strictEqual(row.draft.year, SEASON + 3);
		assert.deepStrictEqual(row.collegeCareer, {
			ctid: -1,
			intakeSeason: SEASON,
			seasonsPlayed: 0,
			redshirted: false,
			stars,
			transfers: [],
			seasons: [],
			awards: [],
		});
	}
});

test("the same seed gives the same class", () => {
	assert.deepStrictEqual(build(SEED), recruits);
	assert.notDeepEqual(build(SEED + 1)[0], recruits[0]);
});

test("an empty quota gives an empty class", () => {
	const none = Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [pos, 0]),
	) as typeof POSITION_PLAN;
	assert.deepStrictEqual(
		withSeededStream(SEED, (rng) =>
			generateCollegeClass(rng, none, SEASON, bioInfo),
		),
		[],
	);
});

const NO_SHIFT = { mean: 0, sd: 0 };
const MIN_DROP = 8;
const MAX_DROP = 16;
const MIN_ORDER_KEPT = 0.9;

const ovrOf = (recruit: Recruit<PlayerWithoutKey>) =>
	recruit.row.ratings.at(-1)!.ovr;
const potOf = (recruit: Recruit<PlayerWithoutKey>) =>
	recruit.row.ratings.at(-1)!.pot;

test("recruits arrive well below the generator's level", () => {
	const unshifted = withSeededStream(SEED, (rng) =>
		generateCollegeClass(rng, quota(), SEASON, bioInfo, NO_SHIFT),
	);
	const drop = meanOf(unshifted.map(ovrOf)) - meanOf(recruits.map(ovrOf));
	assert.isAtLeast(drop, MIN_DROP);
	assert.isAtMost(drop, MAX_DROP);
	assert.isBelow(RECRUIT_RATING_SHIFT.mean, 0);
});

test("a position can be lowered by more than the rest", () => {
	const OFFSET = -10;
	const plain = withSeededStream(SEED, (rng) =>
		generateCollegeClass(rng, quota(), SEASON, bioInfo, NO_SHIFT),
	);
	const offset = withSeededStream(SEED, (rng) =>
		generateCollegeClass(rng, quota(), SEASON, bioInfo, {
			...NO_SHIFT,
			byPosition: { WR: OFFSET },
		}),
	);
	const at = (list: Recruit<PlayerWithoutKey>[], pos: string) =>
		meanOf(list.filter((r) => r.pos === pos).map(ovrOf));
	assert.isBelow(at(offset, "WR"), at(plain, "WR") - 4);
	assert.closeTo(at(offset, "OL"), at(plain, "OL"), 1);
});

test("lowering a class mostly keeps its order by potential", () => {
	const lowered = withSeededStream(SEED, (rng) =>
		generateCollegeClass(rng, quota(), SEASON, bioInfo, { mean: -12, sd: 0 }),
	);
	const unshifted = withSeededStream(SEED, (rng) =>
		generateCollegeClass(rng, quota(), SEASON, bioInfo, NO_SHIFT),
	);
	const names = ({ row }: Recruit<PlayerWithoutKey>) =>
		JSON.stringify([row.firstName, row.lastName, row.hgt, row.born, row.face]);
	const before = new Map(unshifted.map((r) => [names(r), potOf(r)]));
	const shared = lowered.filter((r) => before.has(names(r)));
	assert.isAbove(shared.length, CLASS_SIZE / 2);
	const rho = correlation(
		ranks(shared.map(potOf)),
		ranks(shared.map((r) => before.get(names(r))!)),
	);
	assert.isAbove(rho, MIN_ORDER_KEPT);
});

test("no rating of a recruit leaves the scale, and height is not lowered", () => {
	const unshifted = withSeededStream(SEED, (rng) =>
		generateCollegeClass(rng, quota(), SEASON, bioInfo, NO_SHIFT),
	);
	for (const recruit of recruits) {
		const ratings = recruit.row.ratings.at(-1) as unknown as Record<
			string,
			number
		>;
		for (const key of ["stre", "spd", "thv", "kpw"]) {
			assert.isAtLeast(ratings[key]!, 0);
			assert.isAtMost(ratings[key]!, 100);
		}
	}
	assert.closeTo(
		meanOf(recruits.map((r) => r.row.hgt)),
		meanOf(unshifted.map((r) => r.row.hgt)),
		2,
	);
});
