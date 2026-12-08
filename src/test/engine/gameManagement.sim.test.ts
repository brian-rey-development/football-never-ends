import { makeSeededRandom } from "@fne/kernel";
import { teamGoTendency, type GameSim } from "@fne/football/sim";
import { afterAll, assert, test } from "vitest";
import {
	NFL_SAMPLE_GAMES,
	RATES,
} from "../../../analysis/calibration-football/bench/rates.ts";
import { toleranceFor } from "../../../analysis/calibration-football/bench/rate.ts";
import { FULL } from "../../../analysis/calibration-football/bench/modes.ts";
import { computeMetrics } from "../../../analysis/calibration-football/metrics.ts";
import {
	emptyData,
	playSchedule,
} from "../../../analysis/calibration-football/sim/calibrationSim.ts";
import { range } from "../../common/utils.ts";
import g from "../../worker/util/g.ts";
import { resetG } from "../helpers.ts";
import {
	drawMatchup,
	genRosterPlayers,
	loadRosters,
	type Matchup,
} from "./calibrationLeague.ts";

// The full bench's sample, since in a smaller one the rarest cells move by chance more than their tolerance
const GAMES = FULL.games;
const TEAMS = 32;
const SEED = 21;
const TEST_TIMEOUT_MS = 20 * 60 * 1000;
const originalRandom = Math.random;

// The 32 skills of a league at the evenly spaced points of a normal curve, in standard deviations
const SKILLS = [0.04, 0.12, 0.2, 0.28, 0.36, 0.45, 0.53, 0.63]
	.concat([0.72, 0.83, 0.94, 1.08, 1.23, 1.42, 1.68, 2.15])
	.flatMap((s) => [s, -s]);

const setSchemes = (sim: GameSim, skilled: boolean) => {
	const { lid, season } = sim.settings;
	for (const team of sim.team) {
		team.scheme = {
			passLean: 0,
			// The tendency a team without a scheme draws, so the neutral arm plays as the bench does
			fourthDown: teamGoTendency({ lid, tid: team.id, season }),
			...(skilled ? { gameManagement: SKILLS[team.id]! } : {}),
		};
	}
};

const playArm = async (
	players: Awaited<ReturnType<typeof genRosterPlayers>>,
	schedule: readonly Matchup[],
	skilled: boolean,
) => {
	resetG();
	await loadRosters(players);
	const data = emptyData();
	let game = 0;
	// Each game starts its own stream in both arms, so the arms differ only from the first call that differs
	const onSim = (sim: GameSim) => {
		Math.random = makeSeededRandom(SEED + (game += 1));
		setSchemes(sim, skilled);
	};
	await playSchedule(data, { onSim }, 0, TEAMS, schedule);
	return computeMetrics(data);
};

afterAll(() => {
	Math.random = originalRandom;
	g.setWithoutSavingToDB("godMode", false);
});

test(
	"drawn game management leaves every fourth-down and timeout rate within its tolerance",
	{ timeout: TEST_TIMEOUT_MS },
	async () => {
		assert.lengthOf(SKILLS, TEAMS);
		Math.random = makeSeededRandom(SEED);
		resetG();
		const players = await genRosterPlayers();
		const schedule = range(GAMES).map(() => drawMatchup(TEAMS));
		const neutral = await playArm(players, schedule, false);
		const drawn = await playArm(players, schedule, true);
		const rates = RATES.filter(
			({ id }) => id.startsWith("fourth_") || id.startsWith("timeouts_"),
		);
		assert.isAbove(rates.length, 0);
		const moves = rates.map((rate) => ({
			id: rate.id,
			neutral: neutral[rate.id]!.value!,
			drawn: drawn[rate.id]!.value!,
			tolerance: toleranceFor(rate, GAMES, NFL_SAMPLE_GAMES),
		}));
		for (const m of moves) {
			console.log(
				`${m.id.padEnd(28)} neutral ${m.neutral.toFixed(3)} drawn ${m.drawn.toFixed(3)} move ${(m.drawn - m.neutral).toFixed(3)} tolerance ${m.tolerance.toFixed(3)}`,
			);
		}
		assert.deepStrictEqual(
			moves.filter((m) => Math.abs(m.drawn - m.neutral) > m.tolerance),
			[],
		);
	},
);
