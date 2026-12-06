import { clamp } from "@fne/kernel";
import type { DefenseComposites } from "../talentPassOdds.ts";
import type { CompositeRating, PlayerGameSim } from "../types.ts";
import type { GameSimHost } from "./host.ts";

export type BlockResult = { type: "OL" | "Other"; won: boolean };

type HelperRule = { chance: number; baselineRatio: number };

export type BlockRules = {
	blocking: CompositeRating;
	rushing: keyof DefenseComposites;
	slope: number;
	base: number;
	TE: HelperRule;
	RB: HelperRule;
};

export const PASS_BLOCK_RULES: BlockRules = {
	blocking: "passBlocking",
	rushing: "passRushing",
	slope: 0.45 / 0.25,
	base: 0.5,
	TE: { chance: 0.1, baselineRatio: 0.75 },
	RB: { chance: 0.5, baselineRatio: 0.5 },
};

export const RUN_BLOCK_RULES: BlockRules = {
	blocking: "runBlocking",
	rushing: "runStopping",
	slope: 0.65 / 0.25,
	base: 0.3,
	TE: { chance: 0.75, baselineRatio: 0.85 },
	RB: { chance: 0.25, baselineRatio: 0.6 },
};

const OL_BASELINE_RATIO = 1;
const MAX_BLOCK_WIN = 0.96;

export type BlockingHost = Pick<
	GameSimHost,
	"composites" | "field" | "playersOnField" | "rng"
>;

const blockWon = (
	sim: BlockingHost,
	rules: BlockRules,
	p: PlayerGameSim,
	baselineRatio: number,
) => {
	// This roughly ranges from 1 to 1.25
	const ratio =
		p.compositeRating[rules.blocking] / sim.composites.defense[rules.rushing];
	const probWin = clamp(
		(ratio - baselineRatio) * rules.slope + rules.base,
		0,
		MAX_BLOCK_WIN,
	);
	return sim.rng() < probWin;
};

// OL always block, TE and RB sometimes do, though never the ball carrier
export const drawBlocks = (
	sim: BlockingHost,
	rules: BlockRules,
	carrier?: PlayerGameSim,
) => {
	const blocks = new Map<PlayerGameSim, BlockResult>();
	for (const p of sim.playersOnField[sim.field.o].OL ?? []) {
		blocks.set(p, {
			type: "OL",
			won: blockWon(sim, rules, p, OL_BASELINE_RATIO),
		});
	}
	for (const pos of ["TE", "RB"] as const) {
		const { chance, baselineRatio } = rules[pos];
		for (const p of sim.playersOnField[sim.field.o][pos] ?? []) {
			if (p !== carrier && sim.rng() < chance) {
				blocks.set(p, {
					type: "Other",
					won: blockWon(sim, rules, p, baselineRatio),
				});
			}
		}
	}
	return blocks;
};
