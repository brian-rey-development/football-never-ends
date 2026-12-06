import type { Rng } from "@fne/kernel";
import { PLAY_FIT } from "../generated/playFit.ts";
import { openFieldShift, sampleQuantile, shiftQuantile } from "./passModel.ts";

type Table = { readonly quantiles: readonly number[] };
type Runner = { speed: number; rushing: number };

export type ReturnKind = keyof typeof PLAY_FIT.returns;
export type FumbleContext = keyof typeof PLAY_FIT.fumbleLostRate;

export const KICKOFF_TOUCHBACK_RATE = PLAY_FIT.kickoff.touchbackRate;
export const ONSIDE_RECOVERY_RATE = PLAY_FIT.kickoff.onside.recoveryRate;

const drawFromTable = (table: Table, rand: Rng, shift = 0) =>
	sampleQuantile(table.quantiles, shiftQuantile(rand(), shift));

const drawYards = (table: Table, rand: Rng, shift = 0) =>
	Math.round(drawFromTable(table, rand, shift));

export const drawSackYards = (rand: Rng) => drawYards(PLAY_FIT.sackYards, rand);

export const drawScrambleYards = (rand: Rng, shift: number) =>
	drawYards(PLAY_FIT.scrambleYards, rand, shift);

export const drawPuntDistance = (rand: Rng) =>
	drawYards(PLAY_FIT.puntDistance, rand);

export const drawKickoffLanding = (rand: Rng) =>
	drawYards(PLAY_FIT.kickoff.landing, rand);

export const drawOnsideLanding = (rand: Rng) =>
	drawYards(PLAY_FIT.kickoff.onside.landing, rand);

// One model for every return: the NFL yards of that kind of return, moved by the returner's open field running when the returner is a specialist, while a defender's return of a turnover is the NFL's as it is
export const drawReturnYards = (
	kind: ReturnKind,
	rand: Rng,
	returner?: Runner,
) =>
	drawYards(
		PLAY_FIT.returns[kind],
		rand,
		returner === undefined ? 0 : openFieldShift(returner),
	);

export const fumbleLostRate = (context: FumbleContext) =>
	PLAY_FIT.fumbleLostRate[context];

export const drawFumbleReturnYards = (lost: boolean, rand: Rng) =>
	drawReturnYards(lost ? "fumbleLost" : "fumbleKept", rand);

const drawSeconds = (table: Table, rand: Rng) =>
	Math.max(drawFromTable(table, rand), 0);

const drawTimedKick = (
	fit: { base: Table; perReturnYard: number },
	returnYds: number,
	rand: Rng,
) => drawSeconds(fit.base, rand) + fit.perReturnYard * Math.abs(returnYds);

export const drawPuntSeconds = (returnYds: number, rand: Rng) =>
	drawTimedKick(PLAY_FIT.seconds.punt, returnYds, rand);

export const drawKickoffReturnSeconds = (returnYds: number, rand: Rng) =>
	drawTimedKick(PLAY_FIT.seconds.kickoffReturn, returnYds, rand);

export const drawFieldGoalSeconds = (rand: Rng) =>
	drawSeconds(PLAY_FIT.seconds.fieldGoal, rand);

export const drawOnsideSeconds = (rand: Rng) =>
	drawSeconds(PLAY_FIT.seconds.onside, rand);
