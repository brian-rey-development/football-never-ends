import { assert, beforeAll, test } from "vitest";
import { engineTeamFromProRoster } from "../../../../test/collegeFixtures.ts";
import { genLeague } from "../../../../test/engine/calibrationLeague.ts";
import type { TeamGameSim } from "@fne/football/sim";
import { playGame } from "./game.ts";

const SEASON = 2031;
const SEED = 77;
const PINNED_KEYS = ["drb", "tgtTrk", "covTgt"];

let home: TeamGameSim;
let away: TeamGameSim;

beforeAll(async () => {
	await genLeague();
	home = await engineTeamFromProRoster(0);
	away = await engineTeamFromProRoster(1);
});

test("the lines of a played college game carry the pros' advanced stat keys", () => {
	const { lines } = playGame(home, away, SEASON, SEED);
	for (const key of PINNED_KEYS) {
		assert.isTrue(
			lines.some((line) => (line.stats[key] ?? 0) !== 0),
			`no line carries ${key}`,
		);
	}
});
