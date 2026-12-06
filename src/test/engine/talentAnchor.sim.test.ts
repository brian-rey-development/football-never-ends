import { assert, beforeAll, test } from "vitest";
import { GameSim } from "@fne/football/sim";
import loadTeams from "../../worker/core/game/loadTeams.ts";
import { toGameSimTeam } from "../../worker/core/game/getGameResult.ts";
import g from "../../worker/util/g.ts";
import { randInt } from "../../common/random.ts";
import { genLeague } from "./gameSimTestUtils.ts";
import {
	NEUTRAL_TALENT_PASS_ODDS,
	MAX_TALENT_PASS_ODDS,
	MIN_TALENT_PASS_ODDS,
} from "@fne/football/sim";
import { gameSimSettings } from "../../worker/core/game/gameSimSettings.ts";

const LEAGUES = 12;
const PAIRINGS_PER_LEAGUE = 40;
const TEST_TIMEOUT_MS = 120_000;
const MEAN_TOLERANCE = 0.02;
const MAX_SHARE_AT_LIMIT = 0.12;
const AT_LIMIT_EPSILON = 1e-9;

const talentOdds = async (tidA: number, tidB: number) => {
	const teams = await loadTeams([tidA, tidB], {});
	const pair = [teams[tidA]!, teams[tidB]!] as const;
	const game = new GameSim({
		gid: 0,
		teams: [toGameSimTeam(pair[0]), toGameSimTeam(pair[1])],
		baseInjuryRate: g.get("injuryRate"),
		settings: gameSimSettings(),
		doPlayByPlay: false,
		homeCourtFactor: 1,
		allStarGame: false,
		neutralSite: true,
		rng: Math.random,
	});
	return [0, 1].map((o) => {
		game.field.o = o === 0 ? 0 : 1;
		game.field.d = o === 0 ? 1 : 0;
		game.updatePlayersOnField("starters");
		return game.rules.getTalentPassOdds();
	});
};

const odds: number[] = [];

beforeAll(async () => {
	for (let league = 0; league < LEAGUES; league += 1) {
		await genLeague();
		const teamCount = g.get("numActiveTeams");
		for (let i = 0; i < PAIRINGS_PER_LEAGUE; i += 1) {
			const a = randInt(0, teamCount - 1);
			const b = (a + randInt(1, teamCount - 1)) % teamCount;
			odds.push(...(await talentOdds(a, b)));
		}
	}
}, TEST_TIMEOUT_MS);

test("the talent anchor is the mean talent pass odds of generated teams", () => {
	const mean = odds.reduce((sum, x) => sum + x, 0) / odds.length;
	assert.closeTo(mean, NEUTRAL_TALENT_PASS_ODDS, MEAN_TOLERANCE);
});

test("the limits sit symmetrically around the anchor and rarely bind", () => {
	assert.closeTo(
		NEUTRAL_TALENT_PASS_ODDS - MIN_TALENT_PASS_ODDS,
		MAX_TALENT_PASS_ODDS - NEUTRAL_TALENT_PASS_ODDS,
		AT_LIMIT_EPSILON,
	);
	const atLimit = odds.filter(
		(x) =>
			x <= MIN_TALENT_PASS_ODDS + AT_LIMIT_EPSILON ||
			x >= MAX_TALENT_PASS_ODDS - AT_LIMIT_EPSILON,
	);
	assert.isBelow(atLimit.length / odds.length, MAX_SHARE_AT_LIMIT);
});
