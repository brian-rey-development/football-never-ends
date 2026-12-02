import { assert, test } from "vitest";
import type { CollegeCareer, CollegePlayer } from "../types.ts";
import { POSITION_COUNTS } from "@fne/football";
import {
	chooseDeparture,
	type CollegeView,
	type DraftContext,
	expectedValues,
	outlooks,
	SMALL_SCHOOL_SHARE,
} from "./draftPool.ts";
import { PLAN_POSITIONS } from "../roster/positionPlan.ts";

const SEASON = 2030;
const SEED = 91;
const TEAMS = 4;
const PRO_TEAMS = 32;

type Spec = {
	pid: number;
	value: number;
	// Seasons since intake, counting this one
	year?: number;
	watch?: number;
	pos?: string;
};

const career = (year: number): CollegeCareer => ({
	ctid: 0,
	intakeSeason: SEASON - year + 1,
	seasonsPlayed: year - 1,
	redshirted: false,
	stars: 3,
	transfers: [],
	seasons: [],
	awards: [],
});

const player = ({ pid, value, year = 4, watch, pos = "WR" }: Spec) =>
	({
		pid,
		value,
		watch,
		pos,
		born: { year: SEASON - 18 - year, loc: "" },
		ratings: [{ pos }],
		collegeCareer: career(year),
	}) as unknown as CollegePlayer;

const view = (players: CollegePlayer[]): CollegeView => ({
	players,
	season: SEASON,
	seed: SEED,
	depthOf: () => 0,
	strengthOf: () => 0.5,
});

const context = (
	room: number,
	undrafted: number,
	teams = TEAMS,
): DraftContext => ({
	value: valueOf,
	room,
	undrafted,
	teams,
});

const valueOf = (p: CollegePlayer) =>
	(p as CollegePlayer & { value: number }).value;

const pidsOf = (players: CollegePlayer[]) => players.map((p) => p.pid);

const seniors = (count: number) =>
	Array.from({ length: count }, (_, i) =>
		player({ pid: i + 1, value: 100 - i }),
	);

test("the most valued leavers are the pool, the next wait as undrafted and the rest are gone", () => {
	const chosen = chooseDeparture(view(seniors(10)), context(3, 2));
	assert.deepStrictEqual(pidsOf(chosen.pool), [1, 2, 3]);
	assert.deepStrictEqual(pidsOf(chosen.undrafted), [4, 5]);
	assert.deepStrictEqual(pidsOf(chosen.gone), [6, 7, 8, 9, 10]);
	assert.lengthOf(chosen.stays, 0);
});

test("a watched leaver always enters the pool, in place of its last player", () => {
	const players = seniors(10);
	players[8] = player({ pid: 9, value: 92, watch: 1 });
	const chosen = chooseDeparture(view(players), context(3, 2));
	assert.sameMembers(pidsOf(chosen.pool), [1, 2, 9]);
	assert.deepStrictEqual(pidsOf(chosen.undrafted), [3, 4]);
});

test("with no room and no undrafted class every leaver is gone", () => {
	const chosen = chooseDeparture(view(seniors(6)), context(0, 0));
	assert.lengthOf(chosen.pool, 0);
	assert.lengthOf(chosen.undrafted, 0);
	assert.lengthOf(chosen.gone, 6);
});

test("players with seasons left stay, and a freshman is never asked", () => {
	const players = [
		player({ pid: 1, value: 90 }),
		player({ pid: 2, value: 99, year: 1 }),
		player({ pid: 3, value: 99, year: 2 }),
	];
	const chosen = chooseDeparture(view(players), context(5, 5));
	assert.deepStrictEqual(pidsOf(chosen.pool), [1]);
	assert.sameMembers(pidsOf(chosen.stays), [2, 3]);
});

test("the best juniors mostly declare and the worst mostly stay", () => {
	const juniors = Array.from({ length: 400 }, (_, i) =>
		player({ pid: i + 1, value: 400 - i, year: 3 }),
	);
	const chosen = chooseDeparture(view(juniors), context(400, 0, PRO_TEAMS));
	const left = new Set(pidsOf(chosen.pool));
	const top = juniors.slice(0, PRO_TEAMS).filter((p) => left.has(p.pid));
	const bottom = juniors.slice(-100).filter((p) => left.has(p.pid));
	assert.isAtLeast(top.length, 20);
	assert.isBelow(bottom.length, 30);
});

test("a replay without the pool takes nobody new for it and still fills the undrafted class", () => {
	const players = [
		...seniors(10),
		...Array.from({ length: 30 }, (_, i) =>
			player({ pid: 100 + i, value: 95 - i, year: 3 }),
		),
	];
	const first = chooseDeparture(view(players), context(4, 3));
	const taken = new Set(pidsOf(first.pool));
	const rest = players.filter((p) => !taken.has(p.pid));
	const replay = chooseDeparture(view(rest), context(0, 3));
	assert.lengthOf(replay.pool, 0);
	assert.lengthOf(replay.undrafted, 3);
	assert.isFalse(replay.undrafted.some((p) => taken.has(p.pid)));
});

const CLASS_PER_POSITION = 150;
const ROSTERS = 10;
const BIG_ROOM = ROSTERS * 53;
// How far each position's values sit below the one before it, so that by raw value the first positions would fill a pool
const POSITION_GAP = 1000;

const everyPosition = (year = 4) =>
	PLAN_POSITIONS.flatMap((pos, index) =>
		Array.from({ length: CLASS_PER_POSITION }, (_, i) =>
			player({
				pid: index * CLASS_PER_POSITION + i + 1,
				value: (PLAN_POSITIONS.length - index) * POSITION_GAP - i,
				year,
				pos,
			}),
		),
	);

const countsOf = (players: CollegePlayer[]) =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [
			pos,
			players.filter((p) => p.pos === pos).length,
		]),
	);

test("a pool takes every position in about the share a pro roster has, however the positions compare in value", () => {
	const chosen = chooseDeparture(view(everyPosition()), context(BIG_ROOM, 0));
	const counts = countsOf(chosen.pool);
	assert.lengthOf(chosen.pool, BIG_ROOM);
	for (const pos of PLAN_POSITIONS) {
		const usual = ROSTERS * POSITION_COUNTS[pos];
		assert.isAtLeast(counts[pos]!, usual * 0.5, pos);
		assert.isAtMost(
			counts[pos]!,
			Math.min(CLASS_PER_POSITION, usual * 1.5),
			pos,
		);
	}
});

test("within a position the pool takes the most valued, and the undrafted class the next", () => {
	const chosen = chooseDeparture(view(everyPosition()), context(BIG_ROOM, 53));
	for (const pos of PLAN_POSITIONS) {
		const at = (players: CollegePlayer[]) =>
			players.filter((p) => p.pos === pos).map(valueOf);
		const [pool, undrafted, gone] = [
			at(chosen.pool),
			at(chosen.undrafted),
			at(chosen.gone),
		];
		assert.isAbove(Math.min(...pool), Math.max(...undrafted, -Infinity), pos);
		assert.isAbove(
			Math.min(...undrafted, Infinity),
			Math.max(...gone, -Infinity),
			pos,
		);
	}
	assert.lengthOf(chosen.undrafted, 53);
});

test("the mix of positions changes from one class to the next and is the same on a replay", () => {
	const of = (season: number) =>
		countsOf(
			chooseDeparture(
				{ ...view(everyPosition()), season },
				context(BIG_ROOM, 0),
			).pool,
		);
	assert.deepStrictEqual(of(SEASON), of(SEASON));
	assert.notDeepEqual(of(SEASON), of(SEASON + 1));
});

test("the best juniors of positions the market values less are still told they would go early", () => {
	const juniors = everyPosition(3);
	const chosen = chooseDeparture(view(juniors), context(0, 0, PRO_TEAMS));
	const stays = new Set(pidsOf(chosen.stays));
	const lesser = PLAN_POSITIONS.slice(4, 9);
	const of = (pick: (group: CollegePlayer[]) => CollegePlayer[]) =>
		lesser
			.flatMap((pos) => pick(juniors.filter((p) => p.pos === pos)))
			.filter((p) => !stays.has(p.pid));
	assert.isAtLeast(of((group) => group.slice(0, 3)).length, 8);
	assert.isBelow(of((group) => group.slice(-20)).length, 30);
});

test("expected values count every position, so the last slots are worth what the lesser valued positions are", () => {
	const SIZE = 57;
	const values = expectedValues(
		view(everyPosition()),
		SEASON,
		context(0, 0),
		SIZE,
	);
	assert.lengthOf(values, SIZE);
	assert.isBelow(values.at(-1)!, 2 * POSITION_GAP);
	assert.isAbove(values[0]!, (PLAN_POSITIONS.length - 1) * POSITION_GAP);
});

test("the outlook is given for early candidates only", () => {
	const players = [
		player({ pid: 1, value: 90 }),
		player({ pid: 2, value: 80, year: 3 }),
		player({ pid: 3, value: 70, year: 2 }),
	];
	const seen = outlooks(view(players), context(5, 0));
	assert.deepStrictEqual([...seen.keys()], [2]);
});

test("expected values have the size asked, fall slot by slot and count the small schools", () => {
	const SIZE = 20;
	const values = expectedValues(view(seniors(40)), SEASON, context(0, 0), SIZE);
	assert.lengthOf(values, SIZE);
	for (let i = 1; i < SIZE; i++) {
		assert.isAtMost(values[i]!, values[i - 1]!);
	}
	assert.strictEqual(values[0], 100);
	const fromCollege = Math.round(SIZE * (1 - SMALL_SCHOOL_SHARE));
	assert.isAbove(values.at(-1)!, 100 - fromCollege - 1);
});

test("a class of doubtful juniors is expected to be worth less than a class of seniors", () => {
	const SIZE = 12;
	const of = (year: number) =>
		Array.from({ length: 90 }, (_, i) =>
			player({ pid: i + 1, value: 100 - i, year }),
		);
	const sure = expectedValues(view(of(4)), SEASON, context(0, 0), SIZE);
	const doubtful = expectedValues(view(of(3)), SEASON, context(0, 0), SIZE);
	assert.lengthOf(doubtful, SIZE);
	assert.isBelow(doubtful[SIZE - 1]!, sure[SIZE - 1]!);
});

test("a later draft counts the players who will be seniors by then", () => {
	const players = [
		...seniors(5),
		...Array.from({ length: 20 }, (_, i) =>
			player({ pid: 50 + i, value: 50 - i, year: 3 }),
		),
	];
	const later = expectedValues(view(players), SEASON + 1, context(0, 0), 8);
	assert.lengthOf(later, 8);
	assert.isAtMost(later[0]!, 50);
});

test("a class nobody is in has no expected values", () => {
	assert.deepStrictEqual(
		expectedValues(view(seniors(5)), SEASON + 3, context(0, 0), 8),
		[],
	);
});
