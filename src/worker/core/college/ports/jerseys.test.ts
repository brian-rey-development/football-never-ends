import { assert, beforeAll, test } from "vitest";
import { resetG } from "../../../../test/helpers.ts";
import {
	isJerseyNumberAllowedForPos,
	steadyJerseyNumber,
} from "../../player/genJerseyNumber.ts";
import { type NumberedPlayer, rosterNumbers } from "./jerseys.ts";

const SEASON = 2027;
const ROSTER_SIZE = 90;
const POSITIONS = [
	"QB",
	"RB",
	"WR",
	"TE",
	"OL",
	"DL",
	"LB",
	"CB",
	"S",
	"K",
	"P",
];

beforeAll(() => {
	resetG();
});

const player = (pid: number, overrides: Partial<NumberedPlayer> = {}) => ({
	pid,
	pos: POSITIONS[pid % POSITIONS.length]!,
	intakeSeason: SEASON - (pid % 4),
	jerseyNumber: undefined,
	...overrides,
});

const roster = (size: number, firstPid = 1) =>
	Array.from({ length: size }, (_, i) => player(firstPid + i));

test("a full roster wears numbers its players' positions allow, none of them twice", () => {
	const players = roster(ROSTER_SIZE);
	const numbers = rosterNumbers(players);
	assert.equal(numbers.size, ROSTER_SIZE);
	assert.equal(new Set(numbers.values()).size, ROSTER_SIZE);
	const byPid = new Map(players.map((p) => [p.pid, p]));
	const allowed = [...numbers].filter(([pid, number]) =>
		isJerseyNumberAllowedForPos(number, byPid.get(pid)!.pos),
	);
	// A crowded position spills into other numbers, so most but not all stay within their own
	assert.isAbove(allowed.length, ROSTER_SIZE * 0.8);
});

test("a player keeps the number he wears, and otherwise starts from the one his portrait showed", () => {
	const kept = player(1, { jerseyNumber: "44" });
	const fresh = player(2);
	const numbers = rosterNumbers([kept, fresh]);
	assert.equal(numbers.get(1), "44");
	assert.equal(numbers.get(2), steadyJerseyNumber(2, fresh.pos));
});

test("of two teammates with one number, the longer-serving keeps it", () => {
	const senior = player(5, { jerseyNumber: "7", intakeSeason: SEASON - 3 });
	const newcomer = player(3, { jerseyNumber: "7", intakeSeason: SEASON });
	const numbers = rosterNumbers([newcomer, senior]);
	assert.equal(numbers.get(5), "7");
	assert.notEqual(numbers.get(3), "7");
});

test("the same roster always gets the same numbers, in any order", () => {
	const players = roster(ROSTER_SIZE, 500);
	const byPid = (numbers: Map<number, string>) =>
		[...numbers].sort(([a], [b]) => a - b);
	assert.deepEqual(
		byPid(rosterNumbers(players)),
		byPid(rosterNumbers(players.toReversed())),
	);
});
