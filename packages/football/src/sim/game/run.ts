import { truncGaussWith, randIntWith } from "@fne/kernel";
import type { Position } from "../../types.ts";
import { PLAY_SECONDS } from "../clockRules.ts";
import {
	scrambleMeanYards,
	SCRAMBLE_SPREAD_YARDS,
	SCRAMBLE_MIN_YARDS,
	SCRAMBLE_MAX_YARDS,
	SCRAMBLE_BREAKAWAY_CHANCE,
	SCRAMBLE_MAX_BREAKAWAY_EXTRA,
	SCRAMBLE_MAX_LOSS_RECOVERY,
} from "../dropbackRates.ts";
import { ESTIMATED_SECONDS_PER_KNEEL } from "../fourthDownRules.ts";
import { YARDS_NEEDED_TO_KNEEL } from "../kneelRules.ts";
import { personnelOf } from "../personnel.ts";
import { drawRunLane } from "../playLocation.ts";
import { drawRunYards } from "../runModel.ts";
import type { PlayerGameSim } from "../types.ts";
import { boundedYdsBallCarrier } from "./goDown.ts";
import type { GameSimHost, RulesHost } from "./host.ts";
import { pickPlayer, getTopPlayerOnField } from "./lineup.ts";
import { doTackle, playKey } from "./tackle.ts";
import { doSafety, doFumble } from "./turnovers.ts";
import { drawBlocks, RUN_BLOCK_RULES } from "./blocking.ts";

export type RunHost = Pick<
	GameSimHost,
	| "allStarGame"
	| "awaitingAfterTouchdown"
	| "clockState"
	| "compositeScale"
	| "currentPlay"
	| "field"
	| "id"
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

// Scrambles tend to be longer runs
export const scrambleYdsRaw = (sim: RunHost, p: PlayerGameSim) => {
	const meanYds = scrambleMeanYards(
		p.compositeRating.rushing,
		sim.team[sim.field.o].compositeRating.runBlocking,
		sim.team[sim.field.d].compositeRating.runStopping,
	);
	let ydsRaw = Math.round(
		truncGaussWith(
			sim.rng,
			meanYds,
			SCRAMBLE_SPREAD_YARDS,
			SCRAMBLE_MIN_YARDS,
			SCRAMBLE_MAX_YARDS,
		),
	);

	if (sim.rng() < SCRAMBLE_BREAKAWAY_CHANCE) {
		ydsRaw += randIntWith(sim.rng, 0, SCRAMBLE_MAX_BREAKAWAY_EXTRA);
	}

	// Fewer TFL
	if (ydsRaw < 0) {
		ydsRaw += randIntWith(sim.rng, 0, SCRAMBLE_MAX_LOSS_RECOVERY);
	}

	return ydsRaw;
};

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

const logHandoff = (sim: RunHost, p: PlayerGameSim) => {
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

const drawRunYds = (sim: RunHost, p: PlayerGameSim, qbScramble: boolean) => {
	const { o, d } = sim.field;
	const ydsRaw = qbScramble
		? scrambleYdsRaw(sim, p)
		: drawRunYards(
				{
					yardsToGoal: 100 - sim.field.scrimmage,
					runnerRushing: p.compositeRating.rushing,
					blocking: sim.team[o].compositeRating.runBlocking,
					defense: sim.team[d].compositeRating.runStopping,
				},
				sim.rng,
			);
	return boundedYdsBallCarrier(
		sim,
		Math.round(ydsRaw * sim.settings.rushYdsFactor),
	);
};

const endRun = (
	sim: RunHost,
	p: PlayerGameSim,
	yds: number,
	{ td, safety }: { td: boolean; safety: boolean },
) => {
	if (td) {
		sim.currentPlay.addEvent({ type: "rusTD", p });
	} else if (safety) {
		doSafety(sim);
	} else {
		doTackle(sim, { ydsFromScrimmage: yds });
	}
};

const logRun = (
	sim: RunHost,
	p: PlayerGameSim,
	yds: number,
	{ td, safety }: { td: boolean; safety: boolean },
	qbScramble: boolean,
) => {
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
		lane: drawRunLane(playKey(sim, yds), qbScramble),
	});
};

// A fumble after the run only happens on a plain run, the rest is too tangled to replay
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
	sim.rules.checkPenalties("run", { ballCarrier: p, playYds: yds });
	const scored = sim.currentPlay.addEvent({ type: "rus", p, yds, rbw });
	endRun(sim, p, yds, scored);
	logRun(sim, p, yds, scored, qbScramble);
	if (!scored.td && !scored.safety && sim.rng() < sim.rules.probFumble(p)) {
		// The run may have set it
		sim.awaitingAfterTouchdown = false;
		return dt + doFumble(sim, p, 0);
	}
	return dt;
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
