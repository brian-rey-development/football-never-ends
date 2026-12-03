import { assert, describe, test } from "vitest";
import ovr from "./ovr.ts";

const INJURED_GAMES_REMAINING = 2;
const PLAY_THROUGH_INJURIES: [number, number] = [4, 4];
const REPEAT_CALLS = 3;
const QB_OVR = 80;

const INJURY_OPTIONS = {
	accountForInjuredPlayers: {
		numDaysInFuture: 0,
		playThroughInjuries: PLAY_THROUGH_INJURIES,
	},
};

const makeQb = (gamesRemaining: number) => ({
	injury: {
		type: gamesRemaining > 0 ? "Sprained Ankle" : "Healthy",
		gamesRemaining,
	},
	value: QB_OVR,
	ratings: { ovr: QB_OVR, pos: "QB", ovrs: { QB: QB_OVR, RB: 40 } },
});

describe("team ovr accounting for injuries", () => {
	test("does not change the ratings of the players passed in", () => {
		const players = [makeQb(INJURED_GAMES_REMAINING), makeQb(0)];
		const before = structuredClone(players);

		for (let i = 0; i < REPEAT_CALLS; i++) {
			ovr(players, INJURY_OPTIONS);
		}

		assert.deepStrictEqual(players, before);
	});

	test("rates a team lower when its starter plays through an injury", () => {
		const healthy = ovr([makeQb(0)], INJURY_OPTIONS);
		const injured = ovr([makeQb(INJURED_GAMES_REMAINING)], INJURY_OPTIONS);

		assert.isBelow(injured, healthy);
	});
});
