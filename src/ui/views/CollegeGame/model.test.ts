import { assert, test } from "vitest";
import {
	leaderOf,
	summaryRows,
	teamColorVars,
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

const varsOf = (away: string, home: string) =>
	teamColorVars(game(team(away), team(home))) as Record<string, string>;

const NEUTRAL_LIGHT = "#5b6573";

test("a home team whose main color reads as the away team's wears another of its colors", () => {
	const vars = varsOf("AUB", "LSU");
	const lsuPurple = varsOf("LSU", "AUB")["--cg-away-light"];
	assert.notStrictEqual(vars["--cg-home-light"], NEUTRAL_LIGHT);
	assert.notStrictEqual(vars["--cg-home-light"], lsuPurple);
	assert.notStrictEqual(vars["--cg-home-light"], vars["--cg-away-light"]);
});

test("two programs that read apart keep their main colors", () => {
	const vars = varsOf("MICH", "OSU");
	assert.strictEqual(
		vars["--cg-home-light"],
		varsOf("OSU", "MICH")["--cg-away-light"],
	);
});

test("a program with no identity gets the neutral slate", () => {
	const vars = varsOf("NOPE", "NOPE2");
	assert.strictEqual(vars["--cg-away-light"], NEUTRAL_LIGHT);
	assert.strictEqual(vars["--cg-home-light"], NEUTRAL_LIGHT);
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
