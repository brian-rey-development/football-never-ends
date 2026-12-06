import { afterEach, assert, describe, test, vi } from "vitest";
import type { GameSim } from "./GameSim.ts";
import { startersTalent } from "./lineup.ts";
import { probPass } from "./playCalling.ts";
import { makeGame } from "./testing/game.ts";

const STARTING_OVR = 0.5;
const STARTING_RECEIVER_WEIGHT = 10.75 / 10;
const STARTING_BLOCKER_WEIGHT = 19.5 / 18;
const STRONG_PASS_RUSH = 0.95;

const setUp = () => {
	const game = makeGame();
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.field.down = 1;
	game.field.toGo = 10;
	game.field.scrimmage = 50;
	game.clockState.clock = 10;
	game.team[0].stat.ptsQtrs = [0];
	game.team[1].stat.ptsQtrs = [0];
	return game;
};

const gamesPlayed = (game: GameSim) =>
	game.team.map((t) => t.player.reduce((sum, p) => sum + p.stat["gp"]!, 0));

afterEach(() => {
	vi.restoreAllMocks();
});

describe("the composites of a lineup", () => {
	test("come from the players it fields, on the side of the ball they play", () => {
		const game = setUp();
		game.updatePlayersOnField("starters");
		const rusher = game.team[1].depth.DL[0]!.compositeRating.passRushing;
		const blocker = game.team[0].depth.OL[0]!.compositeRating.passBlocking;
		const { offense, defense } = game.composites;
		assert.closeTo(defense.passRushing, (STARTING_OVR + rusher) / 2, 1e-12);
		assert.closeTo(
			offense.passBlocking,
			((STARTING_OVR + blocker) / 2) * STARTING_BLOCKER_WEIGHT,
			1e-12,
		);
	});

	test("give extra receivers a bonus beyond the main weights", () => {
		const game = setUp();
		game.updatePlayersOnField("starters");
		assert.closeTo(
			game.composites.offense.receiving,
			STARTING_OVR * STARTING_RECEIVER_WEIGHT,
			1e-12,
		);
	});

	test("are replaced as a whole by the next lineup, never written into a team", () => {
		const game = setUp();
		assert.notProperty(game.team[0], "compositeRating");
		game.updatePlayersOnField("starters");
		const first = game.composites;
		const snapshot = {
			offense: { ...first.offense },
			defense: { ...first.defense },
		};
		game.team[1].depth.DL[0]!.compositeRating.passRushing = STRONG_PASS_RUSH;
		game.updatePlayersOnField("starters");
		assert.notStrictEqual(game.composites, first);
		assert.deepEqual(first, snapshot);
		assert.isAbove(
			game.composites.defense.passRushing,
			first.defense.passRushing,
		);
		assert.notProperty(game.team[0], "compositeRating");
		assert.notProperty(game.team[1], "compositeRating");
	});
});

describe("the talent of the starters", () => {
	test("is measured without a draw, a stat or a lineup", () => {
		const game = setUp();
		game.updatePlayersOnField("starters");
		const field = [...game.playersOnField];
		const played = gamesPlayed(game);
		const composites = game.composites;
		const random = vi.spyOn(Math, "random");
		startersTalent(game);
		assert.strictEqual(random.mock.calls.length, 0);
		assert.deepEqual(gamesPlayed(game), played);
		assert.deepEqual([...game.playersOnField], field);
		assert.strictEqual(game.composites, composites);
	});

	test("takes the quarterback from the top of the depth chart", () => {
		const game = setUp();
		const [starter, backup] = game.team[0].depth.QB;
		assert.strictEqual(startersTalent(game).qb, starter);
		starter!.injured = true;
		assert.strictEqual(startersTalent(game).qb, backup);
	});

	test("drops an injured starter for the next healthy player", () => {
		const game = setUp();
		const [starter] = game.team[1].depth.DL;
		starter!.compositeRating.passRushing = STRONG_PASS_RUSH;
		const healthy = startersTalent(game).composites.defense.passRushing;
		starter!.injured = true;
		const hurt = startersTalent(game).composites.defense.passRushing;
		assert.isBelow(hurt, healthy);
	});

	test("does not change with how tired the starters are", () => {
		const game = setUp();
		const rested = startersTalent(game).composites;
		for (const p of game.team[0].player) {
			p.energy = 0;
		}
		assert.deepEqual(startersTalent(game).composites, rested);
	});
});

describe("a play", () => {
	test("is called without fielding a lineup", () => {
		const game = setUp();
		const lineup = vi.spyOn(game, "updatePlayersOnField");
		const random = vi.spyOn(Math, "random");
		probPass(game);
		assert.strictEqual(lineup.mock.calls.length, 0);
		assert.strictEqual(random.mock.calls.length, 0);
	});

	test("gets one lineup in a whole game", () => {
		const plays: string[] = [];
		const game = makeGame({ onPlay: ({ playType }) => plays.push(playType) });
		const lineup = vi.spyOn(game, "updatePlayersOnField");
		game.run();
		assert.isAbove(plays.length, 100);
		assert.strictEqual(lineup.mock.calls.length, plays.length);
	});
});
