import { makeSeededRandom } from "@fne/kernel";
import { afterAll, expect, test } from "vitest";
import { NFL_EPA_PER_DROPBACK, NFL_EPA_PER_RUN } from "@fne/football";
import g from "../../worker/util/g.ts";
import { drawMatchup, genLeague, initGameSim } from "./calibrationLeague.ts";
import { envFlag, envInteger } from "./calibrationNode.ts";

const DEFAULT_GAMES = 500;
const SEED = 23;
const TIMEOUT_MS = 30 * 60 * 1000;
const DECIMALS = 3;
// Loose bounds that only catch a broken pipeline, the printed report is what judges realism
const MAX_ABS_CPOE = 10;
const MAX_ABS_EPA = 0.5;

const KEYS = [
	"pssTrk",
	"pssCmpTrk",
	"pssCmpExp",
	"fgaTrk",
	"fgTrk",
	"fgExp",
	"drb",
	"drbEpa",
	"rusPly",
	"rusEpa",
] as const;

type Totals = Record<(typeof KEYS)[number], number>;

const originalRandom = Math.random;

afterAll(() => {
	Math.random = originalRandom;
	g.setWithoutSavingToDB("godMode", false);
});

const playGames = async (games: number) => {
	const totals = Object.fromEntries(KEYS.map((k) => [k, 0])) as Totals;
	const numTeams = await genLeague();
	for (let i = 0; i < games; i += 1) {
		const { sim } = await initGameSim(drawMatchup(numTeams), false);
		const result = sim.run();
		for (const team of result.team) {
			for (const key of KEYS) {
				totals[key] += team.stat[key];
			}
		}
	}
	return totals;
};

const line = (name: string, engine: number, nfl: number) =>
	`${name.padEnd(22)} engine ${engine.toFixed(DECIMALS).padStart(7)}  NFL ${nfl.toFixed(DECIMALS).padStart(7)}`;

test.skipIf(!envFlag("CALIBRATE"))(
	"advanced stats realism report",
	{ timeout: TIMEOUT_MS },
	async () => {
		Math.random = makeSeededRandom(SEED);
		const games = envInteger("CALIBRATE_GAMES") ?? DEFAULT_GAMES;
		const t = await playGames(games);
		const cpoe = (100 * (t.pssCmpTrk - t.pssCmpExp)) / t.pssTrk;
		const fgoe = (t.fgTrk - t.fgExp) / t.fgaTrk;
		const epaDropback = t.drbEpa / t.drb;
		const epaRun = t.rusEpa / t.rusPly;
		// The observer models are fit on these NFL seasons with an intercept, so NFL CPOE and FGOE are zero by construction
		console.log(
			[
				`Advanced stats over ${games} games`,
				line("CPOE (points)", cpoe, 0),
				line("FG over expected/att", fgoe, 0),
				line("EPA per dropback", epaDropback, NFL_EPA_PER_DROPBACK),
				line("EPA per designed run", epaRun, NFL_EPA_PER_RUN),
			].join("\n"),
		);
		expect(Math.abs(cpoe)).toBeLessThan(MAX_ABS_CPOE);
		expect(Math.abs(epaDropback)).toBeLessThan(MAX_ABS_EPA);
		expect(Math.abs(epaRun)).toBeLessThan(MAX_ABS_EPA);
	},
);
