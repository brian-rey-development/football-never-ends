import type { PassLocation } from "../../playByPlay.ts";
import { randIntWith, choiceWith, clamp } from "@fne/kernel";
import type { TeamNum } from "../../playByPlay.ts";
import { PLAY_SECONDS } from "../clockRules.ts";
import {
	SACK_NFL_SCALE,
	scrambleProbability,
	DROPBACK_FUMBLE_CHANCE,
} from "../dropbackRates.ts";
import {
	sackMatchupFactor,
	MAX_SACK_PROB,
	type PassStateEffect,
	NO_STATE_EFFECT,
	interceptionMatchupFactor,
	interceptionMultiplier,
	MAX_INT_PROB,
	completionProbability,
	drawAirYards,
} from "../passModel.ts";
import {
	calledSackChance,
	callPassEffect,
	type DefensiveCall,
} from "../defensiveCall.ts";
import { resolvePass } from "../passOutcome.ts";
import { drawSackYards } from "../specialTeamsModel.ts";
import { passStateWindowMinutes } from "../passState.ts";
import { passStateEffect } from "../passStateEffect.ts";
import { personnelOf } from "../personnel.ts";
import { drawPassLocation } from "../playLocation.ts";
import type { PlayerGameSim } from "../types.ts";
import { boundedYdsBallCarrier } from "./goDown.ts";
import type { GameSimHost, RulesHost } from "./host.ts";
import { pickPlayer, getTopPlayerOnField } from "./lineup.ts";
import { playKey, doTackle } from "./tackle.ts";
import { doSafety, doFumble, doInterception } from "./turnovers.ts";
import { type BlockResult, drawBlocks, PASS_BLOCK_RULES } from "./blocking.ts";
import { callDefense } from "./defenseCall.ts";

export type PassHost = Pick<
	GameSimHost,
	| "allStarGame"
	| "clockState"
	| "clockSituation"
	| "compositeScale"
	| "composites"
	| "currentPlay"
	| "field"
	| "doRun"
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
	RulesHost<
		| "checkPenalties"
		| "probComplete"
		| "probForgetToGoDown"
		| "probFumble"
		| "probInt"
		| "probSack"
		| "probScramble"
	>;

// The clock runs on after a sack, so nflverse cannot time one and these stay the original's
export const SACK_SECONDS = { min: 3, max: 8 } as const;

// Track skAlw only if this is a DL/LB sack
const pickSackBlocker = (
	sim: PassHost,
	d: TeamNum,
	p: PlayerGameSim,
	pbw: Map<PlayerGameSim, BlockResult>,
) => {
	let ol;
	const dl = sim.playersOnField[d].DL;
	const lb = sim.playersOnField[d].LB;
	if ((dl && dl.includes(p)) || (lb && lb.includes(p))) {
		// Get rid of Array.from https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Iterator/map - Chrome 122, Firefox 131, Safari 18.4
		const passBlockLossPlayers = Array.from(pbw.entries())
			.filter(([p, { type, won }]) => !won && type === "OL")
			.map(([p]) => p);
		if (passBlockLossPlayers.length > 0) {
			ol = choiceWith(sim.rng, passBlockLossPlayers);
		}

		// If no OL lost his pass block, then assume this was a coverage sack or QB's fault
	}
	return ol;
};

type Sack = {
	qb: PlayerGameSim;
	p: PlayerGameSim;
	ol: PlayerGameSim | undefined;
	yds: number;
};

export const finishSack = (sim: PassHost, { qb, p, ol, yds }: Sack) => {
	const { safety } = sim.currentPlay.addEvent({
		type: "sk",
		qb,
		p,
		ol,
		yds,
	});
	if (safety) {
		doSafety(sim, p);
	}
	sim.playByPlay.logEvent({
		type: "sack",
		clock: sim.clockState.clock,
		names: [qb.name, p.name],
		totalDefSk: sim.allStarGame
			? undefined
			: p.seasonStats["defSk"] + p.stat["defSk"],
		safety,
		t: sim.currentPlay.state.initial.o,
		yds,
	});
	return randIntWith(sim.rng, SACK_SECONDS.min, SACK_SECONDS.max);
};

const doSack = (
	sim: PassHost,
	qb: PlayerGameSim,
	pbw: Map<PlayerGameSim, BlockResult>,
) => {
	const { d } = sim.currentPlay.state.initial;
	const p = pickPlayer(sim, d, "passRushing", undefined, 5);
	const yds = sim.currentPlay.boundedYds(drawSackYards(sim.rng));
	const ol = pickSackBlocker(sim, d, p, pbw);
	return finishSack(sim, { qb, p, ol, yds });
};

export const passProtection = (sim: PassHost) => {
	return (
		sim.composites.offense.passBlocking / sim.composites.defense.passRushing
	);
};

export const probSack = (sim: PassHost, qb: PlayerGameSim) => {
	const p =
		((0.06 * sim.composites.defense.passRushing) /
			(0.5 *
				(qb.compositeRating.avoidingSacks +
					sim.composites.offense.passBlocking))) *
		sackMatchupFactor(passProtection(sim)) *
		SACK_NFL_SCALE *
		sim.settings.sackFactor;
	return clamp(p, 0, MAX_SACK_PROB);
};

export const probInt = (
	sim: PassHost,
	qb: PlayerGameSim,
	defender: PlayerGameSim,
	airYds: number,
	state: PassStateEffect = NO_STATE_EFFECT,
) => {
	const p =
		((((0.004 * sim.composites.defense.passCoverage +
			0.022 * defender.compositeRating.passCoverage) /
			(0.5 *
				(qb.compositeRating.passingVision +
					qb.compositeRating.passingAccuracy))) *
			sim.composites.defense.passRushing) /
			sim.composites.offense.passBlocking) *
		interceptionMatchupFactor(
			sim.composites.defense.passCoverage,
			passProtection(sim),
		) *
		interceptionMultiplier(airYds) *
		state.interceptionMultiplier *
		sim.settings.intFactor;
	return clamp(p, 0, MAX_INT_PROB);
};

export const probComplete = (
	sim: PassHost,
	qb: PlayerGameSim,
	target: PlayerGameSim,
	defender: PlayerGameSim,
	airYds: number,
	state: PassStateEffect = NO_STATE_EFFECT,
) => {
	const p =
		completionProbability({
			airYds,
			stateShift: state.completionShift,
			yardsToGoal: 100 - sim.field.scrimmage,
			qbAccuracy: qb.compositeRating.passingAccuracy,
			qbDeep: qb.compositeRating.passingDeep,
			qbVision: qb.compositeRating.passingVision,
			receiverCatching: target.compositeRating.catching,
			receiverOpen: target.compositeRating.gettingOpen,
			coverage:
				0.5 *
				(defender.compositeRating.passCoverage +
					sim.composites.defense.passCoverage),
			protection: passProtection(sim),
		}) * sim.settings.completionFactor;
	return clamp(p, 0, 0.95);
};

// A try is not a play of the NFL fit, which leaves them out, and the score it is thrown at already has its six points, so the deficit would be wrong too
export const currentPassStateEffect = (sim: PassHost) => {
	if (
		sim.twoPointConversionTeam !== undefined ||
		sim.clockState.clock > passStateWindowMinutes(sim.settings.quarterLength)
	) {
		return NO_STATE_EFFECT;
	}
	return passStateEffect(sim.clockSituation());
};

export const drawAirYds = (
	sim: PassHost,
	qb: PlayerGameSim,
	target: PlayerGameSim,
	state: PassStateEffect = NO_STATE_EFFECT,
) => {
	const airYds = drawAirYards(
		{
			stateShift: state.airShift,
			stateScale: state.airScale,
			down: sim.field.down,
			toGo: sim.field.toGo,
			yardsToGoal: 100 - sim.field.scrimmage,
			qbDeep: qb.compositeRating.passingDeep,
			receiverOpen: target.compositeRating.gettingOpen,
		},
		sim.rng,
	);
	return clamp(airYds, -sim.field.scrimmage, 100 - sim.field.scrimmage);
};

const passYds = (sim: PassHost, airYds: number, yac: number) => {
	return boundedYdsBallCarrier(
		sim,
		Math.round((airYds + yac) * sim.settings.passYdsFactor),
	);
};

export const probScramble = (sim: PassHost, qb?: PlayerGameSim) => {
	return clamp(
		scrambleProbability(qb?.ovrs.RB ?? 0) * sim.settings.scrambleFactor,
		0,
		1,
	);
};

const TARGET_BY_CATCHING = 0.2;
const DEFENDER_CREDITED_ON_INCOMPLETE = 0.28;

type Dropback = {
	qb: PlayerGameSim;
	pbw: ReturnType<typeof drawBlocks>;
	call: DefensiveCall;
};

type Throw = {
	target: PlayerGameSim;
	defender: PlayerGameSim;
	interception: boolean;
	complete: boolean;
	airYds: number;
	yds: number;
};

// A foul before the snap ends the play there
const startDropback = (sim: PassHost) => {
	const { o, d } = sim.field;
	sim.updatePlayersOnField("pass");
	if (sim.rules.checkPenalties("beforeSnap")) {
		return undefined;
	}
	const call = callDefense(sim);
	const pbw = drawBlocks(sim, PASS_BLOCK_RULES);
	const qb = getTopPlayerOnField(sim, o, "QB");
	sim.currentPlay.addEvent({ type: "dropback", qb, pbw });
	sim.playByPlay.logEvent({
		type: "dropback",
		clock: sim.clockState.clock,
		names: [qb.name],
		t: o,
		personnel: personnelOf(sim.playersOnField[o], sim.playersOnField[d]),
	});
	return { qb, pbw, call };
};

// The pocket can end the play before a throw, with a fumble, a sack or a scramble
const pressureOutcome = (
	sim: PassHost,
	{ qb, pbw, call }: Dropback,
	dt: number,
) => {
	if (
		sim.rng() < DROPBACK_FUMBLE_CHANCE &&
		sim.rng() < sim.rules.probFumble(qb)
	) {
		const yds = sim.currentPlay.boundedYds(drawSackYards(sim.rng));
		return dt + doFumble(sim, qb, yds, "dropback");
	}
	if (sim.rng() < calledSackChance(sim.rules.probSack(qb), call)) {
		return doSack(sim, qb, pbw);
	}
	if (
		sim.rules.probScramble(sim.playersOnField[sim.field.o].QB?.[0]) > sim.rng()
	) {
		return sim.doRun(true);
	}
	return undefined;
};

const resolveThrow = (
	sim: PassHost,
	{ qb, call }: Dropback,
	target: PlayerGameSim,
	defender: PlayerGameSim,
) => {
	const state = callPassEffect(currentPassStateEffect(sim), call);
	const requested = drawAirYds(sim, qb, target, state);
	return resolvePass(
		{
			airYds: requested,
			yardsToGoal: 100 - sim.field.scrimmage,
			interceptionProbability: sim.rules.probInt(
				qb,
				defender,
				requested,
				state,
			),
			completionProbability: sim.rules.probComplete(
				qb,
				target,
				defender,
				requested,
				state,
			),
			receiver: {
				speed: target.compositeRating.speed,
				rushing: target.compositeRating.rushing,
			},
			yacShift: state.yacShift,
		},
		sim.rng,
	);
};

const throwPass = (sim: PassHost, dropback: Dropback): Throw => {
	const { o, d } = sim.field;
	const target = pickPlayer(
		sim,
		o,
		sim.rng() < TARGET_BY_CATCHING ? "catching" : "gettingOpen",
		["WR", "TE", "RB"],
		1.5,
	);
	const defender = pickPlayer(sim, d, "passCoverage", undefined, 2);
	const { interception, complete, airYds, yac } = resolveThrow(
		sim,
		dropback,
		target,
		defender,
	);
	const yds = passYds(sim, airYds, yac);
	sim.rules.checkPenalties("pass", {
		ballCarrier: target,
		playYds: yds,
		incompletePass: !complete && !interception,
	});
	sim.currentPlay.addEvent({
		type: "pss",
		qb: dropback.qb,
		target,
		defender,
		airYds,
	});
	return { target, defender, interception, complete, airYds, yds };
};

export type Catch = {
	qb: PlayerGameSim;
	target: PlayerGameSim;
	yds: number;
	airYds: number;
	dt: number;
	// Left out, the side of the field is drawn for the commentary
	loc?: PassLocation;
	outOfBounds?: boolean;
	tackle: () => void;
};

// Logged only after every stat is in, so the live box score does not run ahead of the play
const completionEvent = (
	sim: PassHost,
	{ qb, target, yds, airYds, loc }: Catch,
	{ td, safety }: { td: boolean; safety: boolean },
) => ({
	type: "passComplete" as const,
	clock: sim.clockState.clock,
	names: [qb.name, target.name],
	safety,
	t: sim.field.o,
	td,
	twoPointConversionTeam: sim.twoPointConversionTeam,
	yds,
	airYds,
	yac: yds - airYds,
	loc: loc ?? drawPassLocation(playKey(sim, yds), "complete", airYds),
});

const totalTDs = (sim: PassHost, { qb, target }: Catch) => ({
	totalPssTD: sim.allStarGame
		? undefined
		: qb.seasonStats["pssTD"] + qb.stat["pssTD"],
	totalRecTD: sim.allStarGame
		? undefined
		: target.seasonStats["recTD"] + target.stat["recTD"],
});

const logScoredCatch = (
	sim: PassHost,
	pass: Catch,
	scored: { td: boolean; safety: boolean },
) => {
	const { qb, target } = pass;
	const event = completionEvent(sim, pass, scored);
	if (scored.td) {
		sim.currentPlay.addEvent({ type: "pssTD", qb, target });
	}
	// Before the log, or the safety's points show up on the kickoff after it
	if (scored.safety) {
		doSafety(sim);
	}
	sim.playByPlay.logEvent({ ...totalTDs(sim, pass), ...event });
	if (!scored.td && !scored.safety) {
		pass.tackle();
	}
};

// A fumble after the catch only happens on a plain completion, the rest is too tangled to replay. Nobody loses the ball after stepping out with it
export const finishCatch = (sim: PassHost, pass: Catch) => {
	const { qb, target, yds, dt, outOfBounds } = pass;
	const scored = sim.currentPlay.addEvent({
		type: "pssCmp",
		qb,
		target,
		yds,
		outOfBounds,
	});
	const inPlay = !scored.td && !scored.safety && !outOfBounds;
	if (inPlay && sim.rng() < sim.rules.probFumble(target)) {
		sim.playByPlay.logEvent({
			totalPssTD: undefined,
			totalRecTD: undefined,
			...completionEvent(sim, pass, scored),
		});
		return dt + doFumble(sim, target, 0, "catch");
	}
	logScoredCatch(sim, pass, scored);
	return dt;
};

const incompletePass = (sim: PassHost, qb: PlayerGameSim, pass: Throw) => {
	const { target, defender, yds, airYds } = pass;
	sim.currentPlay.addEvent({
		type: "pssInc",
		defender:
			sim.rng() < DEFENDER_CREDITED_ON_INCOMPLETE ? defender : undefined,
	});
	sim.playByPlay.logEvent({
		type: "passIncomplete",
		clock: sim.clockState.clock,
		names: [qb.name, target.name],
		t: sim.field.o,
		yds,
		airYds,
		loc: drawPassLocation(playKey(sim, yds), "incomplete", airYds),
	});
};

export const doPass = (sim: PassHost) => {
	const dropback = startDropback(sim);
	if (!dropback) {
		return 0;
	}
	const { qb } = dropback;
	const dt = randIntWith(
		sim.rng,
		PLAY_SECONDS.dropback.min,
		PLAY_SECONDS.dropback.max,
	);
	const ended = pressureOutcome(sim, dropback, dt);
	if (ended !== undefined) {
		return ended;
	}
	const pass = throwPass(sim, dropback);
	if (pass.interception) {
		return dt + doInterception(sim, qb, pass.yds, pass.defender, pass.airYds);
	}
	const elapsed =
		dt + Math.abs(pass.yds) / PLAY_SECONDS.dropback.yardsPerSecond;
	if (pass.complete) {
		const { target, yds, airYds } = pass;
		const tackle = () => doTackle(sim, { ydsFromScrimmage: yds });
		return finishCatch(sim, {
			qb,
			target,
			yds,
			airYds,
			dt: elapsed,
			tackle,
		});
	}
	incompletePass(sim, qb, pass);
	return elapsed;
};
