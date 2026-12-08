import { makeSeededRandom } from "@fne/kernel";
import { afterAll, expect, test } from "vitest";
import { RATING_NORMS } from "../../worker/core/game/fieldResolver/ratingNorms.ts";
import g from "../../worker/util/g.ts";
import { genLeague, initGameSim } from "./calibrationLeague.ts";
import { envFlag } from "./calibrationNode.ts";

const SEED = 11;
const TIMEOUT_MS = 10 * 60 * 1000;
const DECIMALS = 3;
const STARTERS = {
	QB: 1,
	RB: 1,
	WR: 3,
	TE: 1,
	OL: 5,
	DL: 4,
	LB: 3,
	CB: 3,
	S: 2,
} as const;

type Position = keyof typeof STARTERS;
type Composite = keyof (typeof RATING_NORMS)[Position];

const originalRandom = Math.random;

afterAll(() => {
	Math.random = originalRandom;
	g.setWithoutSavingToDB("godMode", false);
});

type Starters = Record<string, Record<Composite, number>[]>;

// One league has only 32 starting passers, too few for a steady deviation
const LEAGUES = 5;

const addLeague = async (starters: Starters) => {
	const teams = await genLeague();
	for (let tid = 0; tid + 1 < teams; tid += 2) {
		const { sim } = await initGameSim([tid, tid + 1], false);
		for (const team of sim.team) {
			for (const [pos, count] of Object.entries(STARTERS)) {
				const depth = team.depth[pos as Position]!.slice(0, count);
				(starters[pos] ??= []).push(...depth.map((p) => p.compositeRating));
			}
		}
	}
};

const startersOfEveryTeam = async () => {
	const starters: Starters = {};
	for (let i = 0; i < LEAGUES; i++) {
		await addLeague(starters);
	}
	return starters;
};

const normOf = (values: number[]) => {
	const mean = values.reduce((a, b) => a + b, 0) / values.length;
	const variance =
		values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
	return [mean, Math.sqrt(variance)].map((v) => Number(v.toFixed(DECIMALS)));
};

// Run with CALIBRATE=1 and paste the printed table into ratingNorms.ts after ratings or generation change
test.skipIf(!envFlag("CALIBRATE"))(
	"measures the starters at every position",
	{ timeout: TIMEOUT_MS },
	async () => {
		Math.random = makeSeededRandom(SEED);
		const starters = await startersOfEveryTeam();
		const table = Object.fromEntries(
			Object.entries(RATING_NORMS).map(([pos, row]) => [
				pos,
				Object.fromEntries(
					Object.keys(row).map((key) => [
						key,
						normOf(starters[pos]!.map((p) => p[key as Composite])),
					]),
				),
			]),
		);
		console.log(JSON.stringify(table));
		expect(Object.keys(table)).toHaveLength(Object.keys(STARTERS).length);
	},
);
