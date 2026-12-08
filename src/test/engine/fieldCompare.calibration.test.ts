import { makeSeededRandom } from "@fne/kernel";
import { afterAll, expect, test } from "vitest";
import { createFieldResolver } from "../../worker/core/game/fieldResolver/index.ts";
import g from "../../worker/util/g.ts";
import {
	drawMatchup,
	genLeague,
	initGameSim,
	type Matchup,
} from "./calibrationLeague.ts";
import { envFlag, envInteger } from "./calibrationNode.ts";

const DEFAULT_GAMES = 400;
const DEFAULT_MATCHUP_GAMES = 200;
const MATCHUPS = 6;
const SEED = 41;
const TIMEOUT_MS = 60 * 60 * 1000;
const KEYS = [
	"pts",
	"pss",
	"pssCmp",
	"pssYds",
	"pssInt",
	"pssSk",
	"rus",
	"rusYds",
] as const;

type Totals = Record<(typeof KEYS)[number], number>;
type Engine = "sampled" | "field";

const originalRandom = Math.random;

afterAll(() => {
	Math.random = originalRandom;
	g.setWithoutSavingToDB("godMode", false);
});

const play = async (engine: Engine, matchup: Matchup, seed: number) => {
	const resolver =
		engine === "field"
			? createFieldResolver({ seed, playbooks: ["proStyle", "proStyle"] })
			: undefined;
	const { sim, ovrs } = await initGameSim(matchup, false, undefined, resolver);
	return { result: sim.run(), ovrs };
};

const rates = async (engine: Engine, matchups: readonly Matchup[]) => {
	Math.random = makeSeededRandom(SEED);
	const games = matchups.length;
	const t = Object.fromEntries(KEYS.map((k) => [k, 0])) as Totals;
	for (let i = 0; i < games; i += 1) {
		const { result } = await play(engine, matchups[i]!, i);
		for (const team of result.team) {
			for (const key of KEYS) {
				t[key] += team.stat[key];
			}
		}
	}
	const dropbacks = t.pss + t.pssSk;
	return {
		"points per team": t.pts / games / 2,
		"plays per team": (dropbacks + t.rus) / games / 2,
		"completion %": (100 * t.pssCmp) / t.pss,
		"yards per attempt": t.pssYds / t.pss,
		"yards per carry": t.rusYds / t.rus,
		"sack %": (100 * t.pssSk) / dropbacks,
		"interception %": (100 * t.pssInt) / t.pss,
		"pass share %": (100 * dropbacks) / (dropbacks + t.rus),
	};
};

const strengths = async (teams: number) => {
	const ovrs: number[] = [];
	for (let tid = 0; tid + 1 < teams; tid += 2) {
		const { ovrs: pair } = await initGameSim([tid, tid + 1], false);
		ovrs.push(pair[0]!, pair[1]!);
	}
	return ovrs;
};

// Stronger team first, from two teams of about the same overall to the best against the worst
const spread = (ovrs: number[]): Matchup[] => {
	const ranked = ovrs.map((_, tid) => tid).sort((a, b) => ovrs[b]! - ovrs[a]!);
	const middle = Math.floor(ranked.length / 2) - 1;
	return Array.from({ length: MATCHUPS }, (_, i) => {
		const reach = Math.round((i * middle) / (MATCHUPS - 1));
		return [ranked[middle - reach]!, ranked[middle + 1 + reach]!] as const;
	});
};

const winShare = async (engine: Engine, matchup: Matchup, games: number) => {
	Math.random = makeSeededRandom(SEED);
	let won = 0;
	for (let i = 0; i < games; i += 1) {
		const { result } = await play(engine, matchup, i);
		const [a, b] = result.team.map((t) => t.stat.pts as number);
		won += a! > b! ? 1 : a === b ? 0.5 : 0;
	}
	return (100 * won) / games;
};

const row = (name: string, sampled: number, field: number) =>
	`${name.padEnd(28)} sampled ${sampled.toFixed(2).padStart(7)}  field ${field.toFixed(2).padStart(7)}`;

test.skipIf(!envFlag("CALIBRATE"))(
	"field and sampled resolvers side by side",
	{ timeout: TIMEOUT_MS },
	async () => {
		const games = envInteger("CALIBRATE_GAMES") ?? DEFAULT_GAMES;
		const each = envInteger("CALIBRATE_MATCHUP_GAMES") ?? DEFAULT_MATCHUP_GAMES;
		const teams = await genLeague();
		// Drawn once, so both engines play the same schedule
		Math.random = makeSeededRandom(SEED);
		const schedule = Array.from({ length: games }, () => drawMatchup(teams));
		const sampled = await rates("sampled", schedule);
		const field = await rates("field", schedule);
		const lines = Object.entries(sampled).map(([name, value]) =>
			row(name, value, field[name as keyof typeof field]),
		);
		const ovrs = await strengths(teams);
		for (const matchup of spread(ovrs)) {
			const gap = ovrs[matchup[0]]! - ovrs[matchup[1]]!;
			lines.push(
				row(
					`win % with ovr gap ${gap.toFixed(0)}`,
					await winShare("sampled", matchup, each),
					await winShare("field", matchup, each),
				),
			);
		}
		console.log(
			[`Over ${games} games, ${each} per matchup`, ...lines].join("\n"),
		);
		expect(field["points per team"]).toBeGreaterThan(0);
	},
);
