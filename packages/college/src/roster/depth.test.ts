import { assert, test } from "vitest";
import { POSITIONS } from "@fne/football";
import {
	buildRosterRecord,
	redshirts,
	type RosterPlayer,
	setDepth,
	STARTERS,
} from "./depth.ts";
import {
	PLAN_POSITIONS,
	type PlanPosition,
	POSITION_PLAN,
} from "./positionPlan.ts";

const SEASON = 2027;
const CTID = 4;
const BASE_RATING = 50;

let nextPid = 1;

const make = (
	pos: PlanPosition,
	rating: number,
	seasonsPlayed = 0,
	overrides: Partial<RosterPlayer> = {},
): RosterPlayer => ({
	pid: nextPid++,
	ctid: CTID,
	pos,
	rating,
	seasonsPlayed,
	redshirted: false,
	intakeSeason: SEASON - seasonsPlayed,
	...overrides,
});

// A roster on the position plan, every player a veteran with ratings that fall with his number
const fullRoster = (without: PlanPosition[] = []) =>
	PLAN_POSITIONS.filter((pos) => !without.includes(pos)).flatMap((pos) =>
		Array.from({ length: POSITION_PLAN[pos] }, (_, i) =>
			make(pos, BASE_RATING - i, 2),
		),
	);

const rest = () => fullRoster(["QB"]);

const listed = (depth: Record<PlanPosition, number[]>) =>
	PLAN_POSITIONS.flatMap((pos) => depth[pos]);

test("seniority is worth a point and a half of rating for each season played", () => {
	const senior = make("QB", 70, 3);
	const freshman = make("QB", 73);
	const star = make("QB", 76);
	const roster = [...fullRoster(["QB"]), freshman, senior, star];
	assert.deepStrictEqual(setDepth(roster).QB, [
		star.pid,
		senior.pid,
		freshman.pid,
	]);
});

test("equal players are ordered by pid", () => {
	const first = make("RB", 60);
	const second = make("RB", 60);
	const roster = [...fullRoster(["RB"]), second, first];
	assert.deepStrictEqual(setDepth(roster).RB, [first.pid, second.pid]);
});

test("a full roster lists every player once, at his own position", () => {
	const roster = fullRoster();
	const depth = setDepth(roster);
	assert.sameMembers(
		listed(depth),
		roster.map((p) => p.pid),
	);
	for (const pos of PLAN_POSITIONS) {
		assert.strictEqual(depth[pos].length, POSITION_PLAN[pos], pos);
	}
});

test("a roster with no kicker still has one, taken from the punters", () => {
	const roster = [...fullRoster(["K"]), make("P", 40, 1)];
	const depth = setDepth(roster);
	const punters = roster.filter((p) => p.pos === "P").map((p) => p.pid);
	assert.strictEqual(depth.K.length, STARTERS.K);
	assert.include(punters, depth.K[0]);
	assert.strictEqual(depth.P.length, 1);
});

test("with no kicker and one punter, a quarterback kicks", () => {
	const roster = fullRoster(["K"]);
	const depth = setDepth(roster);
	const quarterbacks = roster.filter((p) => p.pos === "QB").map((p) => p.pid);
	assert.include(quarterbacks, depth.K[0]);
	assert.strictEqual(depth.P.length, STARTERS.P);
});

test("every position has its starters, whatever is missing", () => {
	const roster = fullRoster(["K", "P", "TE", "CB"]);
	const depth = setDepth(roster);
	for (const pos of PLAN_POSITIONS) {
		assert.isAtLeast(depth[pos].length, STARTERS[pos], pos);
	}
	assert.strictEqual(new Set(listed(depth)).size, roster.length);
});

test("a roster too small to field a team is an error", () => {
	assert.throws(() => setDepth([make("QB", 60)]), /too small/i);
});

test("a true freshman who does not start is redshirted", () => {
	const backup = make("QB", 68);
	const roster = [...rest(), make("QB", 70, 2), backup, make("QB", 40, 1)];
	assert.deepStrictEqual(redshirts(roster, setDepth(roster), SEASON), [
		backup.pid,
	]);
});

test("a true freshman who starts plays", () => {
	const star = make("QB", 90);
	const roster = [...rest(), make("QB", 70, 2), star, make("QB", 40, 1)];
	assert.deepStrictEqual(redshirts(roster, setDepth(roster), SEASON), []);
});

test("a position keeps a backup who can play, so only the deepest freshman sits out", () => {
	const [second, third] = [make("QB", 65), make("QB", 40)];
	const roster = [...rest(), make("QB", 70, 2), second, third];
	assert.deepStrictEqual(redshirts(roster, setDepth(roster), SEASON), [
		third.pid,
	]);
});

test("a line keeps its five starters and three more able to play", () => {
	const veterans = Array.from({ length: 5 }, (_, i) => make("OL", 80 - i, 2));
	const freshmen = Array.from({ length: 5 }, (_, i) => make("OL", 50 - i));
	const roster = [...fullRoster(["OL"]), ...veterans, ...freshmen];
	assert.sameMembers(
		redshirts(roster, setDepth(roster), SEASON),
		freshmen.slice(-2).map((p) => p.pid),
	);
});

test("a player past his first season is never redshirted", () => {
	const veteran = make("QB", 30, 0, { intakeSeason: SEASON - 1 });
	const already = make("QB", 20, 0, { redshirted: true });
	const roster = [
		...rest(),
		make("QB", 70, 2),
		make("QB", 65, 1),
		veteran,
		already,
	];
	assert.deepStrictEqual(redshirts(roster, setDepth(roster), SEASON), []);
});

test("the roster record lists every player once and survives a clone", () => {
	const roster = fullRoster();
	const other = fullRoster().map((p) => ({ ...p, ctid: CTID + 1 }));
	const record = buildRosterRecord(
		SEASON,
		new Map([
			[CTID, roster],
			[CTID + 1, other],
		]),
		new Map([
			[CTID, setDepth(roster)],
			[CTID + 1, setDepth(other)],
		]),
	);
	const cloned = structuredClone(record);

	assert.deepStrictEqual(cloned, record);
	assert.strictEqual(record.season, SEASON);
	assert.sameMembers(
		[...record.pid],
		[...roster, ...other].map((p) => p.pid),
	);
	assert.strictEqual(new Set(record.pid).size, record.pid.length);
});

test("the roster record carries position, depth, class year and redshirt", () => {
	const starter = make("QB", 70, 2);
	const freshman = make("QB", 40, 0, { redshirted: true });
	const roster = [...fullRoster(["QB"]), starter, make("QB", 60, 1), freshman];
	const record = buildRosterRecord(
		SEASON,
		new Map([[CTID, roster]]),
		new Map([[CTID, setDepth(roster)]]),
	);
	const at = (pid: number) => record.pid.indexOf(pid);

	assert.strictEqual(POSITIONS[record.pos[at(starter.pid)]!], "QB");
	assert.strictEqual(record.ctid[at(starter.pid)], CTID);
	assert.strictEqual(record.depth[at(starter.pid)], 0);
	assert.strictEqual(record.depth[at(freshman.pid)], 2);
	assert.strictEqual(record.classYear[at(starter.pid)], 3);
	assert.strictEqual(record.classYear[at(freshman.pid)], 1);
	assert.strictEqual(record.redshirt[at(freshman.pid)], 1);
	assert.strictEqual(record.redshirt[at(starter.pid)], 0);
});
