import { assert, beforeAll, test } from "vitest";
import type { CollegeTeam } from "@fne/college";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import { resetG } from "../../../../test/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { createPrograms } from "./programs.ts";
import { withSeededStream, updateRegime } from "@fne/college";
import { coachNamer } from "./coachNames.ts";

const SEASON = 2026;
const SEED = 31;

let bioInfo: PlayerBioInfoProcessed;
let team: CollegeTeam;

beforeAll(async () => {
	resetG();
	bioInfo = await loadNames();
	[team] = withSeededStream(SEED, (rng) =>
		createPrograms(rng, SEASON, bioInfo, PROGRAMS),
	) as [CollegeTeam];
});

const played = () => ({
	...team,
	history: [
		{
			season: SEASON,
			won: 12,
			lost: 1,
			confWon: 8,
			confLost: 1,
			rank: 2,
			level: 90,
			coach: team.regime.coach,
		},
	],
});

test("a program whose coach was hired away gets a new regime even after a great season", () => {
	const next = withSeededStream(SEED, (rng) =>
		updateRegime(rng, played(), SEASON, coachNamer(bioInfo, rng), true),
	);
	assert.notStrictEqual(next.regime, team.regime);
	assert.strictEqual(next.regime.startSeason, SEASON + 1);
});

test("a program that did not play still loses a coach who was hired away", () => {
	const next = withSeededStream(SEED, (rng) =>
		updateRegime(rng, team, SEASON, coachNamer(bioInfo, rng), true),
	);
	assert.strictEqual(next.regime.startSeason, SEASON + 1);
});

test("without the flag a program that did not play keeps its coach", () => {
	const next = withSeededStream(SEED, (rng) =>
		updateRegime(rng, team, SEASON, coachNamer(bioInfo, rng)),
	);
	assert.strictEqual(next, team);
});
