import { clamp } from "@fne/kernel";
import {
	DESPERATION_OVERTIME_PASS_SHARE,
	DESPERATION_PASS_SHARES,
} from "../../generated/clockFit.ts";
import { lookupPassRate } from "../../generated/passRates.ts";
import { nflSecondsLeft } from "../../model/matchModel/nflSecondsLeft.ts";
import { DESPERATION_MAX_SCRIMMAGE, desperationTier } from "../clockRules.ts";
import {
	fourthDownProbabilities,
	averageKicker,
	offenseEdge,
	type FourthDownManagement,
} from "../fourthDownChoice.ts";
import {
	type RuleState,
	forcedPlay,
	SECONDS_PER_MINUTE,
	shouldNeverPunt,
} from "../fourthDownRules.ts";
import { teamGoTendency } from "../fourthDownTendency.ts";
import { valueModelApplies } from "../fourthDownValue.ts";
import { timeoutsCountedOn, hasRoomToKneel } from "../kneelRules.ts";
import {
	type GameSituation,
	shiftLogOdds,
	getTimePhase,
	LATE_PHASE_SHARE,
} from "../situation.ts";
import { NEUTRAL_TALENT_PASS_ODDS } from "../talentAnchor.ts";
import { talentShift, talentPassOdds } from "../talentPassOdds.ts";
import { getNumKneelsToRunOutClock } from "./goDown.ts";
import type { GameSimHost, RulesHost } from "./host.ts";
import { startersTalent } from "./lineup.ts";
import { kickoffAfterEndOfPeriod } from "./periods.ts";
import { chooseTry } from "./specialTeams/twoPoint.ts";
import { probOnside } from "./specialTeams/kickoff.ts";

export type PlayCallingHost = Pick<
	GameSimHost,
	| "allStarGame"
	| "awaitingAfterSafety"
	| "awaitingAfterTouchdown"
	| "awaitingKickoff"
	| "clockState"
	| "compositeScale"
	| "currentPlay"
	| "field"
	| "settings"
	| "id"
	| "overtimeState"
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
		| "getTalentPassOdds"
		| "probForgetToGoDown"
		| "probMadeFieldGoal"
	>;

const TALENT_WEIGHT = 0.5;

const MAX_TALENT_SHIFT = 0.25;

// A league-wide fgAccuracyFactor should change fourth-down decisions, so the average kicker the real one is compared with always uses the default
const DEFAULT_FG_ACCURACY_FACTOR = 1;

export const probPass = (sim: PlayCallingHost) => {
	const scoreDiff =
		sim.team[sim.field.o].stat.pts - sim.team[sim.field.d].stat.pts;
	const quarter = sim.team[0].stat.ptsQtrs.length;
	const desperatePassShare = desperationPassShare(sim, -scoreDiff, quarter);
	if (desperatePassShare !== undefined) {
		return scaledPassProb(sim, desperatePassShare);
	}

	const shift = talentShift({
		talentPassOdds: sim.rules.getTalentPassOdds(),
		neutralPassOdds: NEUTRAL_TALENT_PASS_ODDS,
		weight: TALENT_WEIGHT,
		maxShift: MAX_TALENT_SHIFT,
	});
	const situation: GameSituation = {
		down: sim.field.down,
		toGo: sim.field.toGo,
		yardsToGoal: 100 - sim.field.scrimmage,
		scoreDiff,
		phase: timePhaseOf(sim, quarter),
	};
	const lean = sim.team[sim.field.o].scheme?.passLean ?? 0;
	return scaledPassProb(
		sim,
		shiftLogOdds(lookupPassRate(situation), shift + lean),
	);
};

const scaledPassProb = (sim: PlayCallingHost, prob: number) => {
	return clamp(prob * sim.settings.passFactor, 0, 1);
};

export const timePhaseOf = (sim: PlayCallingHost, quarter: number) => {
	const periodMinutes =
		quarter > sim.settings.numPeriods
			? sim.settings.overtimeLength
			: sim.settings.quarterLength;
	return getTimePhase({
		quarter,
		numPeriods: sim.settings.numPeriods,
		minutesLeft: sim.clockState.clock,
		lateMinutes: periodMinutes * LATE_PHASE_SHARE,
	});
};

export const desperationPassShare = (
	sim: PlayCallingHost,
	ptsDown: number,
	quarter: number,
) => {
	if (
		sim.field.scrimmage >= DESPERATION_MAX_SCRIMMAGE ||
		quarter < sim.settings.numPeriods
	) {
		return undefined;
	}
	if (quarter > sim.settings.numPeriods) {
		return ptsDown > 0 ? DESPERATION_OVERTIME_PASS_SHARE : undefined;
	}
	const tier = desperationTier(
		ptsDown,
		sim.clockState.clock,
		sim.settings.quarterLength,
	);
	return DESPERATION_PASS_SHARES[tier];
};

export const getTalentPassOdds = (sim: PlayCallingHost) => {
	const { qb, composites } = startersTalent(sim);
	return talentPassOdds({
		qbFactor: qb ? qb.ovrs.QB / 100 : undefined,
		offense: composites.offense,
		defense: composites.defense,
		neutral: NEUTRAL_TALENT_PASS_ODDS,
	});
};

export const getRuleState = (
	sim: PlayCallingHost,
	quarter: number,
	ptsDown: number,
): RuleState => {
	return {
		down: sim.field.down,
		quarter,
		numPeriods: sim.settings.numPeriods,
		minutesLeft: sim.clockState.clock,
		quarterMinutes: sim.settings.quarterLength,
		scoreDiff: -ptsDown,
		probMakeFieldGoal: sim.rules.probMadeFieldGoal(),
		periodEndsWithKickoff: kickoffAfterEndOfPeriod(sim, quarter),
		suddenDeath: sim.settings.overtimeType === "suddenDeath",
		overtimeState: sim.overtimeState,
		timeouts: sim.clockState.timeouts[sim.field.o],
	};
};

const regulationSecondsLeft = (sim: PlayCallingHost, quarter: number) =>
	nflSecondsLeft({
		period: quarter,
		clockSeconds: sim.clockState.clock * SECONDS_PER_MINUTE,
		numPeriods: sim.settings.numPeriods,
		quarterLengthMinutes: sim.settings.quarterLength,
	});

const fourthDownManagement = (
	sim: PlayCallingHost,
	quarter: number,
): FourthDownManagement | undefined => {
	const skill = sim.team[sim.field.o].scheme?.gameManagement;
	if (!skill || !valueModelApplies(quarter, sim.settings.numPeriods)) {
		return undefined;
	}
	return {
		skill,
		secondsLeft: regulationSecondsLeft(sim, quarter),
		timeoutsOffense: sim.clockState.timeouts[sim.field.o],
		timeoutsDefense: sim.clockState.timeouts[sim.field.d],
	};
};

// Returns undefined when the offense goes for it, which getPlayType then turns into a pass or run
export const getFourthDownPlay = (
	sim: PlayCallingHost,
	quarter: number,
	ptsDown: number,
	neverPunt: boolean,
): "fieldGoal" | "punt" | undefined => {
	const kicker = sim.team[sim.field.o].depth.K.find((p) => !p.injured);
	const { composites } = startersTalent(sim);
	const probs = fourthDownProbabilities({
		toGo: sim.field.toGo,
		yardsToGoal: 100 - sim.field.scrimmage,
		scoreDiff: -ptsDown,
		phase: timePhaseOf(sim, quarter),
		probMakeFieldGoal: sim.rules.probMadeFieldGoal(),
		probMakeFieldGoalAverageKicker: kicker
			? sim.rules.probMadeFieldGoal(
					averageKicker(kicker, sim.compositeScale[sim.field.o]),
					undefined,
					DEFAULT_FG_ACCURACY_FACTOR,
				)
			: 0,
		offenseEdge: offenseEdge(
			sim.field.toGo,
			composites.offense,
			composites.defense,
		),
		teamTendency:
			sim.team[sim.field.o].scheme?.fourthDown ??
			teamGoTendency({
				lid: sim.settings.lid,
				tid: sim.team[sim.field.o].id,
				season: sim.settings.season,
			}),
		goFactor: sim.settings.fourthDownFactor,
		neverPunt,
		management: fourthDownManagement(sim, quarter),
	});
	const roll = sim.rng();
	if (roll < probs.go) {
		return undefined;
	}
	return roll < probs.go + probs.fieldGoal ? "fieldGoal" : "punt";
};

// Does it make sense to kneel? Depends on clock time and opponent timeouts, if they'd use them (see the timeout logic in simPlay)
const getLateLeadPlay = (
	sim: PlayCallingHost,
	ptsDown: number,
): "kneel" | "run" | undefined => {
	const numKneels = getNumKneelsToRunOutClock(sim, {
		numTimeouts: timeoutsCountedOn({
			lead: -ptsDown,
			timeoutsLeft: sim.clockState.timeouts[sim.field.d],
		}),
	});
	if (numKneels === undefined) {
		return undefined;
	}
	// Make sure there's room to lose some yards on each kneel without a safety
	if (hasRoomToKneel({ numKneels, scrimmage: sim.field.scrimmage })) {
		return "kneel";
	}
	// We don't have room to kneel, so probably just run
	if (sim.rng() < 0.9) {
		return "run";
	}
	return undefined;
};

export const getPlayType = (sim: PlayCallingHost) => {
	if (sim.awaitingKickoff !== undefined) {
		return sim.rng() < probOnside(sim) ? "onsideKick" : "kickoff";
	}

	const ptsDown =
		sim.team[sim.field.d].stat.pts - sim.team[sim.field.o].stat.pts;
	const quarter = sim.team[0].stat.ptsQtrs.length;

	if (sim.awaitingAfterTouchdown) {
		return chooseTry(sim, ptsDown, quarter);
	}

	if (quarter >= sim.settings.numPeriods && ptsDown < 0) {
		const lateLeadPlay = getLateLeadPlay(sim, ptsDown);
		if (lateLeadPlay !== undefined) {
			return lateLeadPlay;
		}
	}

	const ruleState = getRuleState(sim, quarter, ptsDown);
	const forced = forcedPlay(ruleState);
	if (forced === "fieldGoalLate" || forced === "fieldGoal") {
		return forced;
	}

	if (sim.field.down === 4 && forced === undefined) {
		const fourthDownPlay = getFourthDownPlay(
			sim,
			quarter,
			ptsDown,
			shouldNeverPunt(ruleState),
		);
		if (fourthDownPlay) {
			return fourthDownPlay;
		}
	}

	if (sim.rng() < probPass(sim)) {
		return "pass";
	}

	return "run";
};
