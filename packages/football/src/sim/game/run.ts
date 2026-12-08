import { randIntWith } from "@fne/kernel";
import type { Position } from "../../types.ts";
import { PLAY_SECONDS } from "../clockRules.ts";
import { callRunShift } from "../defensiveCall.ts";
import { ESTIMATED_SECONDS_PER_KNEEL } from "../fourthDownRules.ts";
import { goalClass } from "../goalClasses.ts";
import { YARDS_NEEDED_TO_KNEEL } from "../kneelRules.ts";
import type { RunLane } from "../../playByPlay.ts";
import { personnelOf } from "../personnel.ts";
import { drawRunLane } from "../playLocation.ts";
import {
	drawRunYards,
	runMatchupTerm,
	WITHIN_CLASS_SHIFT,
} from "../runModel.ts";
import { drawScrambleYards } from "../specialTeamsModel.ts";
import type { PlayerGameSim } from "../types.ts";
import { boundedYdsBallCarrier } from "./goDown.ts";
import type { GameSimHost, RulesHost } from "./host.ts";
import { pickPlayer, getTopPlayerOnField } from "./lineup.ts";
import { doTackle, playKey } from "./tackle.ts";
import { doSafety, doFumble } from "./turnovers.ts";
import { drawBlocks, RUN_BLOCK_RULES } from "./blocking.ts";
import { callDefense } from "./defenseCall.ts";

export type RunHost = Pick<
	GameSimHost,
	| "allStarGame"
	| "awaitingAfterTouchdown"
	| "clockState"
	| "compositeScale"
	| "composites"
	| "currentPlay"
	| "field"
	| "id"
	| "order"
	| "settings"
	| "playByPlay"
	| "playersOnField"
	| "recordStat"
	| "rng"
	| "team"
	| "twoPointConversionTeam"
	| "updatePlayersOnField"
> &
	RulesHost<"checkPenalties" | "probForgetToGoDown" | "probFumble">;

// A scramble's yards are the NFL's, moved by the blocking matchup as a designed run is. The runner's rushing composite is centered on backs, so a quarterback's would pull every scramble short
export const scrambleYdsRaw = (sim: RunHost) =>
	drawScrambleYards(
		sim.rng,
		WITHIN_CLASS_SHIFT *
			runMatchupTerm(
				sim.composites.offense.runBlocking,
				sim.composites.defense.runStopping,
			),
	);

const QB_RUN_SHARE = 0.5;
const WR_RUN_SHARE_UNTIL = 0.57;

// Mostly a back's run, sometimes the QB's or a receiver's. A foul before the snap ends the play there
const designedRunPositions = (sim: RunHost): Position[] | undefined => {
	const positions: Position[] = ["RB"];
	const rand = sim.rng();
	const rbs = sim.playersOnField[sim.field.o].RB ?? [];
	if (rand < QB_RUN_SHARE || rbs.length === 0) {
		positions.push("QB");
	} else if (rand < WR_RUN_SHARE_UNTIL) {
		positions.push("WR");
	}
	sim.updatePlayersOnField("run");
	return sim.rules.checkPenalties("beforeSnap") ? undefined : positions;
};

export const logHandoff = (sim: RunHost, p: PlayerGameSim) => {
	const { o, d } = sim.field;
	const qb = getTopPlayerOnField(sim, o, "QB");
	sim.playByPlay.logEvent({
		type: "handoff",
		clock: sim.clockState.clock,
		t: o,
		names: p === qb ? [qb.name] : [qb.name, p.name],
		personnel: personnelOf(sim.playersOnField[o], sim.playersOnField[d]),
	});
};

// A scramble breaks a pass play, so the defense's call was the pass's and the scramble yards already hold it
const designedRunYds = (sim: RunHost, p: PlayerGameSim) => {
	const yardsToGoal = 100 - sim.field.scrimmage;
	const call = callDefense(sim);
	return drawRunYards(
		{
			yardsToGoal,
			runnerRushing: p.compositeRating.rushing,
			blocking: sim.composites.offense.runBlocking,
			defense: sim.composites.defense.runStopping,
			frontShift: callRunShift(call, goalClass(yardsToGoal) !== undefined),
		},
		sim.rng,
	);
};

const drawRunYds = (sim: RunHost, p: PlayerGameSim, qbScramble: boolean) => {
	const ydsRaw = qbScramble ? scrambleYdsRaw(sim) : designedRunYds(sim, p);
	return boundedYdsBallCarrier(
		sim,
		Math.round(ydsRaw * sim.settings.rushYdsFactor),
	);
};

export type Run = {
	p: PlayerGameSim;
	yds: number;
	dt: number;
	rbw?: Map<PlayerGameSim, { won: boolean }>;
	scramble: boolean;
	// Left out, the lane is drawn for the commentary
	lane?: RunLane;
	outOfBounds?: boolean;
	tackle: () => void;
};

type Scored = { td: boolean; safety: boolean };

const endRun = (sim: RunHost, { p, tackle }: Run, { td, safety }: Scored) => {
	if (td) {
		sim.currentPlay.addEvent({ type: "rusTD", p });
	} else if (safety) {
		doSafety(sim);
	} else {
		tackle();
	}
};

const logRun = (sim: RunHost, run: Run, { td, safety }: Scored) => {
	const { p, yds, scramble } = run;
	sim.playByPlay.logEvent({
		type: "run",
		clock: sim.clockState.clock,
		names: [p.name],
		totalRusTD: sim.allStarGame
			? undefined
			: p.seasonStats["rusTD"] + p.stat["rusTD"],
		safety,
		t: sim.field.o,
		td,
		twoPointConversionTeam: sim.twoPointConversionTeam,
		yds,
		lane: run.lane ?? drawRunLane(playKey(sim, yds), scramble),
	});
};

// A fumble after the run only happens on a plain run, the rest is too tangled to replay. Nobody loses the ball after stepping out with it
export const finishRun = (sim: RunHost, run: Run) => {
	const { p, yds, rbw, outOfBounds, dt } = run;
	sim.rules.checkPenalties("run", { ballCarrier: p, playYds: yds });
	const scored = sim.currentPlay.addEvent({
		type: "rus",
		p,
		yds,
		rbw,
		outOfBounds,
	});
	endRun(sim, run, scored);
	logRun(sim, run, scored);
	const inPlay = !scored.td && !scored.safety && !outOfBounds;
	if (inPlay && sim.rng() < sim.rules.probFumble(p)) {
		// The run may have set it
		sim.awaitingAfterTouchdown = false;
		return dt + doFumble(sim, p, 0, "run");
	}
	return dt;
};

export const doRun = (sim: RunHost, qbScramble: boolean = false) => {
	const positions = qbScramble ? ["QB" as const] : designedRunPositions(sim);
	if (!positions) {
		return 0;
	}
	const p = pickPlayer(sim, sim.field.o, "rushing", positions);
	const rbw = qbScramble ? undefined : drawBlocks(sim, RUN_BLOCK_RULES, p);
	logHandoff(sim, p);
	const yds = drawRunYds(sim, p, qbScramble);
	const dt =
		randIntWith(sim.rng, PLAY_SECONDS.run.min, PLAY_SECONDS.run.max) +
		Math.abs(yds) / PLAY_SECONDS.run.yardsPerSecond;
	const tackle = () => doTackle(sim, { ydsFromScrimmage: yds });
	return finishRun(sim, {
		p,
		yds,
		dt,
		rbw,
		scramble: qbScramble,
		tackle,
	});
};

export const doKneel = (sim: RunHost) => {
	const o = sim.field.o;

	sim.updatePlayersOnField("run");

	const qb = getTopPlayerOnField(sim, o, "QB");

	const yds = randIntWith(sim.rng, 0, -YARDS_NEEDED_TO_KNEEL);

	sim.currentPlay.addEvent({
		type: "kneel",
		p: qb,
		yds,
	});

	sim.playByPlay.logEvent({
		type: "kneel",
		clock: sim.clockState.clock,
		names: [qb.name],
		t: o,
		yds,
	});

	// At least ESTIMATED_SECONDS_PER_KNEEL, so if getPlayType decided to kneel to run out the clock, it will make the same decision next play
	const dt = randIntWith(
		sim.rng,
		ESTIMATED_SECONDS_PER_KNEEL,
		ESTIMATED_SECONDS_PER_KNEEL + 1,
	);

	return dt;
};
