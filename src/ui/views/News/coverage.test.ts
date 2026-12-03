import { assert, test } from "vitest";
import { dekOf, headlineOf, injuryOf, threadKey } from "./coverage.ts";
import type { Story, WireTeam } from "./model.ts";

const story = (overrides: Partial<Story>): Story => ({
	eid: 1,
	type: "injured",
	text: "",
	season: 2026,
	score: 20,
	tid: 0,
	tids: [0],
	pids: [12],
	p: { name: "Andre Reed" },
	wire: undefined,
	...overrides,
});

const teams = [
	{ abbrev: "NYG", region: "New York", name: "Giants" },
	{ abbrev: "PHI", region: "Philadelphia", name: "Eagles" },
] as WireTeam[];

test("an injury and its recovery share a storyline, apart from the player's trades", () => {
	const injury = story({});
	const recovery = story({ eid: 2, type: "healed" });
	const trade = story({ eid: 3, type: "trade" });

	assert.strictEqual(threadKey(injury), threadKey(recovery));
	assert.notStrictEqual(threadKey(injury), threadKey(trade));
});

test("an injury headline names the team and spells out a short absence", () => {
	const injury = story({
		text: 'QB <a href="/l/1/player/12">Andre Reed</a> was injured! (Sprained ankle, out for 2 weeks)',
	});
	assert.deepEqual(injuryOf(injury), {
		injury: "Sprained ankle",
		count: 2,
		absence: "two weeks",
	});
	assert.match(
		headlineOf(injury, teams, []) ?? "",
		/Reed .*two weeks|two weeks/,
	);
	assert.match(headlineOf(injury, teams, []) ?? "", /Giants/);
});

test("a layoff of a year reads as an extended absence, not a count of weeks", () => {
	const injury = story({
		text: 'QB <a href="/l/1/player/12">Andre Reed</a> was injured! (Torn ACL, out for 53 weeks)',
	});
	assert.notMatch(headlineOf(injury, teams, []) ?? "", /53/);
	assert.match(dekOf(injury, teams) ?? "", /about a year/);
});

test("a traded player's headline names the team that received the player", () => {
	const trade = story({
		type: "trade",
		tid: undefined,
		tids: [0, 1],
		wire: {
			contract: undefined,
			trade: [
				{ tid: 0, assets: [{ round: 2, season: 2027, originalTid: 1 }] },
				{ tid: 1, assets: [{ pid: 12, name: "Andre Reed" }] },
			],
		},
	});
	const headline = headlineOf(trade, teams, []) ?? "";
	assert.match(headline, /Andre Reed/);
	assert.notMatch(headline, /Giants/);
});

test("a game story uses the real stat line", () => {
	const game = story({
		type: "playerFeat",
		text: '<a href="/l/1/player/12">Andre Reed</a> had <a href="/l/1/game_log/PHI/2026/7">6 sacks</a> in a <a href="/l/1/game_log/PHI/2026/7">27-14</a> win over the Colts.',
	});
	assert.match(headlineOf(game, teams, []) ?? "", /six sacks/);
	assert.strictEqual(dekOf(game, teams), "NYG **27**, Colts **14** · Final");
});

test("a story with no wording of its own keeps the event's sentence", () => {
	assert.isUndefined(headlineOf(story({ type: "award" }), teams, []));
});

const withGm = [{ ...teams[0]!, gm: "Ana Ruiz" }, teams[1]!] as WireTeam[];

const tradeOf = (receiver: number) =>
	story({
		type: "trade",
		tids: [0, 1],
		wire: {
			trade: [
				{ tid: receiver, assets: [{ pid: 12 }] },
				{ tid: 1 - receiver, assets: [] },
			],
		} as unknown as Story["wire"],
	});

test("a trade by the user's team credits the user's GM, from either side", () => {
	assert.match(headlineOf(tradeOf(0), withGm, []) ?? "", /Ana Ruiz/);
	const out = headlineOf(tradeOf(1), withGm, []) ?? "";
	assert.match(out, /Ana Ruiz/);
	assert.match(out, /Eagles/);
});

test("signings, releases and picks by the user's team name the GM, other teams' do not", () => {
	const release = story({ type: "release" });
	assert.strictEqual(
		headlineOf(release, withGm, []),
		"New York GM Ana Ruiz releases Andre Reed",
	);
	assert.notMatch(
		headlineOf(story({ type: "release", tid: 1 }), withGm, []) ?? "",
		/Ruiz/,
	);
	assert.notMatch(headlineOf(release, teams, []) ?? "", /Ruiz/);
});
