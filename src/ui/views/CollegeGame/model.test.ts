import { assert, test } from "vitest";
import {
	leaderOf,
	summaryRows,
	homeAccent,
	type Game,
	type Team,
} from "./model.ts";

const team = (abbrev: string, overrides: Partial<Team> = {}): Team =>
	({
		abbrev,
		totals: {},
		groups: {
			passing: [],
			rushing: [],
			receiving: [],
			defense: [],
			kicking: [],
			returns: [],
		},
		...overrides,
	}) as unknown as Team;

const game = (away: Team, home: Team) => ({ away, home }) as unknown as Game;

const accentOf = (home: string) =>
	homeAccent(game(team("AWAY"), team(home))) as Record<string, string>;

const FALLBACK_LIGHT = "#1f4e8c";

test("the home program's color is the page accent", () => {
	assert.notStrictEqual(accentOf("LSU")["--team-light"], FALLBACK_LIGHT);
	assert.notStrictEqual(
		accentOf("LSU")["--team-light"],
		accentOf("OSU")["--team-light"],
	);
});

test("a program with no identity gets the default accent", () => {
	assert.strictEqual(accentOf("NOPE")["--team-light"], FALLBACK_LIGHT);
});

const player = (pid: number, stats: Record<string, number>) => ({
	pid,
	name: `P${pid}`,
	pos: "QB",
	stats,
});

test("the game leader is the best of both teams by yards", () => {
	const away = team("MICH", {
		groups: {
			...team("MICH").groups,
			passing: [player(1, { pssYds: 180 })],
		},
	});
	const home = team("OSU", {
		groups: {
			...team("OSU").groups,
			passing: [player(2, { pssYds: 282 })],
		},
	});
	const leader = leaderOf(game(away, home), "passing");
	assert.strictEqual(leader?.side, "home");
	assert.strictEqual(leader?.player.pid, 2);
	assert.isUndefined(leaderOf(game(away, home), "rushing"));
});

test("penalties read as count and yards, measured by the yards", () => {
	const rows = summaryRows(
		game(
			team("MICH", { totals: { pen: 3, penYds: 20 } }),
			team("OSU", { totals: { pen: 4, penYds: 40 } }),
		),
	);
	const penalties = rows.find((row) => row.key === "penaltyYards");
	assert.deepEqual(penalties?.away, { value: 20, text: "3–20" });
	assert.deepEqual(penalties?.home, { value: 40, text: "4–40" });
});
