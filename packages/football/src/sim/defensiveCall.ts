import { logistic, type Rng } from "@fne/kernel";
import { DEFENSE_FIT } from "../generated/defenseFit.ts";
import { logit } from "./curve.ts";
import { defenseClass } from "./defenseClasses.ts";
import {
	frontRunShift,
	frontShares,
	meanFrontShift,
	type Front,
} from "./defenseFront.ts";
import { MAX_SACK_PROB, type PassStateEffect } from "./passModel.ts";

type Shell = "oneHigh" | "twoHigh";

// What the defense plays on one snap. The draw reads the down, the distance and the scheme but never the offense's play, so a run and a pass meet the same mix. situation is the defense class of the down and distance
export type DefensiveCall = {
	situation: number;
	front: Front;
	shell: Shell;
	blitz: boolean;
};

// What a coach can tell his defense. The front stays with the coordinator
export type DefenseOrder = Pick<DefensiveCall, "shell" | "blitz">;

// A coordinator's scheme, in log-odds added to the league's chance of a blitz, of a lighter front and of a two-high shell
export type DefenseLean = { blitz: number; front: number; twoHigh: number };

export const NEUTRAL_DEFENSE_LEAN: DefenseLean = {
	blitz: 0,
	front: 0,
	twoHigh: 0,
};

// Set by hand, see tuning.ts: nflverse play-by-play holds no blitz or coverage shell to fit them from
export const BLITZ_SHARE = 0.27;
export const BLITZ_SACK_FACTOR = 1.3;
export const BLITZ_YAC_SHIFT = 0.2;
export const TWO_HIGH_SHARE = 0.5;
export const TWO_HIGH_AIR_SHIFT = -0.2;

const drawFront = (center: number, rng: Rng): Front => {
	const { light, heavy } = frontShares(center);
	const u = rng();
	if (u < heavy) {
		return "heavy";
	}
	return u < heavy + light ? "light" : "base";
};

const blitzShare = (lean: DefenseLean) =>
	logistic(logit(BLITZ_SHARE) + lean.blitz);

const twoHighShare = (lean: DefenseLean) =>
	logistic(logit(TWO_HIGH_SHARE) + lean.twoHigh);

export const drawDefensiveCall = (
	down: number,
	toGo: number,
	lean: DefenseLean,
	rng: Rng,
): DefensiveCall => {
	const situation = defenseClass(down, toGo);
	return {
		situation,
		front: drawFront(DEFENSE_FIT.frontCenter[situation]! + lean.front, rng),
		shell: rng() < twoHighShare(lean) ? "twoHigh" : "oneHigh",
		blitz: rng() < blitzShare(lean),
	};
};

// The league's blitz mix averages the blitz factor to one, so the fitted sack ratio of the class is the class's mean and SACK_NFL_SCALE still gives the NFL rate overall
const NEUTRAL_BLITZ_FACTOR = 1 - BLITZ_SHARE + BLITZ_SHARE * BLITZ_SACK_FACTOR;

export const callSackFactor = (call: DefensiveCall) =>
	(DEFENSE_FIT.sackRatio[call.situation]! *
		(call.blitz ? BLITZ_SACK_FACTOR : 1)) /
	NEUTRAL_BLITZ_FACTOR;

// The call never lifts a chance past the cap of the sack formula, and a chance a rule pins at certainty stays there
export const calledSackChance = (base: number, call: DefensiveCall) =>
	Math.min(base * callSackFactor(call), Math.max(base, MAX_SACK_PROB));

// The other side of each choice takes the opposite shift, weighted so the league's mix adds nothing to the fitted air yards and yards after the catch
const NO_BLITZ_YAC_SHIFT = (-BLITZ_YAC_SHIFT * BLITZ_SHARE) / (1 - BLITZ_SHARE);
const ONE_HIGH_AIR_SHIFT =
	(-TWO_HIGH_AIR_SHIFT * TWO_HIGH_SHARE) / (1 - TWO_HIGH_SHARE);

export const callPassEffect = (
	state: PassStateEffect,
	call: DefensiveCall,
): PassStateEffect => ({
	...state,
	airShift:
		state.airShift +
		(call.shell === "twoHigh" ? TWO_HIGH_AIR_SHIFT : ONE_HIGH_AIR_SHIFT),
	yacShift:
		state.yacShift + (call.blitz ? BLITZ_YAC_SHIFT : NO_BLITZ_YAC_SHIFT),
});

// Inside the 20 the goal line tables already hold the NFL's fronts there, so the front only moves a carry away from its class's mean
export const callRunShift = (call: DefensiveCall, inGoalZone: boolean) => {
	const spread = DEFENSE_FIT.frontSpread;
	const center = DEFENSE_FIT.frontCenter[call.situation]!;
	return (
		frontRunShift(call.front, spread) -
		(inGoalZone ? meanFrontShift(center, spread) : 0)
	);
};
