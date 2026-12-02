import { assert, test } from "vitest";
import {
	buildLeaders,
	leadersAfter,
	leadersOf,
	encodeWeek,
	type PlanPosition,
	type Person,
	type WeekResult,
} from "@fne/college";
import type { CollegeWeek } from "../types.ts";

const PLAYERS = 400;
const STAT_KEYS = [
	"pssYds",
	"pssTD",
	"rusYds",
	"rusTD",
	"recYds",
	"rec",
	"defTckSolo",
	"defTckAst",
	"defSk",
	"defInt",
	"gp",
];
const POSITIONS: PlanPosition[] = ["QB", "RB", "WR", "LB", "S"];
const VALUE_STEPS = 6;
const SPARSE_SHARE = 0.4;

// A small linear generator, so the same totals come back on every run
const stream = (seed: number) => {
	let state = seed;
	return () => {
		state = (state * 1664525 + 1013904223) % 2 ** 32;
		return state / 2 ** 32;
	};
};

const world = (seed: number) => {
	const next = stream(seed);
	const people: Person[] = Array.from({ length: PLAYERS }, (_, i) => ({
		pid: 1000 + ((i * 7) % PLAYERS),
		name: `Player ${i}`,
		pos: POSITIONS[i % POSITIONS.length]!,
		ctid: i % 12,
	}));
	const totals = new Map<number, Record<string, number>>();
	for (const person of people) {
		if (next() < SPARSE_SHARE) {
			continue;
		}
		const stats: Record<string, number> = {};
		for (const key of STAT_KEYS) {
			// Few distinct values, so ties are common and the pid has to break them
			stats[key] = Math.floor(next() * VALUE_STEPS) * (next() < 0.1 ? -1 : 1);
		}
		totals.set(person.pid, stats);
	}
	totals.set(1, { pssYds: 900 });
	return { people, totals };
};

test.each([1, 2, 3, 4, 5])(
	"the leaders from the totals are those of a sort over every player (seed %i)",
	(seed) => {
		const { people, totals } = world(seed);
		const byPid = new Map(people.map((person) => [person.pid, person]));
		assert.deepStrictEqual(
			leadersOf(totals, byPid),
			buildLeaders(totals, people),
		);
	},
);

test("a player with totals who is not in the world is never a leader", () => {
	const { people, totals } = world(9);
	const byPid = new Map(people.map((person) => [person.pid, person]));
	const leaders = leadersOf(totals, byPid);
	assert.isFalse(
		leaders.some((leader) => leader.players.some((p) => p.pid === 1)),
	);
});

test("no totals give a list for every category and nobody in it", () => {
	const leaders = leadersOf(new Map(), new Map());
	assert.isAbove(leaders.length, 0);
	assert.isTrue(leaders.every((leader) => leader.players.length === 0));
});

const WEEKS = 8;
const WEEK_SHARE = 0.5;
const TEAMS = 12;

// A week where about half the players have a line, with values from a few steps so ties are common, and some negative so a leader can fall
const weekOf = (
	week: number,
	people: Person[],
	next: () => number,
	steps: number,
): { record: CollegeWeek; lines: Record<number, Record<string, number>> } => {
	const lines: Record<number, Record<string, number>> = {};
	for (const person of people) {
		if (next() > WEEK_SHARE) {
			continue;
		}
		lines[person.pid] = Object.fromEntries(
			STAT_KEYS.filter(() => next() < WEEK_SHARE).map((key) => [
				key,
				(1 + Math.floor(next() * steps)) *
					(key === "rusYds" && next() < 0.3 ? -1 : 1),
			]),
		);
	}
	const result: WeekResult = {
		week,
		scheduled: [{ week, home: 1, away: 2, conference: true }],
		games: [
			{
				home: 1,
				away: 2,
				score: [1, 0],
				lines: people
					.filter((p) => lines[p.pid])
					.map((p) => ({
						pid: p.pid,
						ctid: p.ctid % TEAMS,
						stats: lines[p.pid]!,
					})),
				injured: [],
			},
		],
		injuries: [],
		active: [],
	};
	return { record: encodeWeek(2026, result), lines };
};

test.each([1, 2, 3, 4, 5, 6])(
	"the leaders after each week come from the leaders before it and match a full count (seed %i)",
	(seed) => {
		const { people } = world(seed);
		const byPid = new Map(people.map((person) => [person.pid, person]));
		const next = stream(seed * 31);
		const totals = new Map<number, Record<string, number>>();
		let leaders = leadersOf(totals, byPid);
		for (let week = 1; week <= WEEKS; week++) {
			const played = weekOf(week, people, next, 3);
			for (const [pid, stats] of Object.entries(played.lines)) {
				const mine = totals.get(Number(pid)) ?? {};
				for (const [key, value] of Object.entries(stats)) {
					mine[key] = (mine[key] ?? 0) + value;
				}
				totals.set(Number(pid), mine);
			}
			leaders = leadersAfter(leaders, played.record, totals, byPid);
			assert.deepStrictEqual(leaders, leadersOf(totals, byPid));
		}
	},
);

const oneWeek = (week: number, lines: [number, Record<string, number>][]) =>
	encodeWeek(2026, {
		week,
		scheduled: [{ week, home: 1, away: 2, conference: true }],
		games: [
			{
				home: 1,
				away: 2,
				score: [1, 0],
				lines: lines.map(([pid, stats]) => ({ pid, ctid: 1, stats })),
				injured: [],
			},
		],
		injuries: [],
		active: [],
	});

test("a leader who falls below a player the week did not touch gives his place to that player", () => {
	const pids = Array.from({ length: 14 }, (_, i) => i + 1);
	const people: Person[] = pids.map((pid) => ({
		pid,
		name: `Player ${pid}`,
		pos: "RB",
		ctid: 1,
	}));
	const byPid = new Map(people.map((person) => [person.pid, person]));
	const first = oneWeek(
		1,
		pids.map((pid) => [pid, { rusYds: 101 - pid }]),
	);
	const totals = new Map(pids.map((pid) => [pid, { rusYds: 101 - pid }]));
	const before = leadersAfter(
		leadersOf(new Map(), byPid),
		first,
		totals,
		byPid,
	);
	assert.strictEqual(before[2]!.players[0]!.pid, 1);

	const loss = oneWeek(2, [[1, { rusYds: -50 }]]);
	totals.set(1, { rusYds: 50 });
	const after = leadersAfter(before, loss, totals, byPid);
	assert.deepStrictEqual(after, leadersOf(totals, byPid));
	assert.deepStrictEqual(
		after[2]!.players.map((p) => p.pid),
		[2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
	);
});
