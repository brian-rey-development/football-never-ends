import { clamp } from "@fne/kernel";
import { drawFieldGoalSeconds } from "../../specialTeamsModel.ts";
import type { TeamNum } from "../../../playByPlay.ts";
import type { PlayerGameSim } from "../../types.ts";
import type { GameSimHost, RulesHost } from "../host.ts";
import { getTopPlayerOnField } from "../lineup.ts";
import { baseFieldGoalProb } from "./fieldGoalLadder.ts";

export type FieldGoalHost = Pick<
	GameSimHost,
	| "clockState"
	| "compositeScale"
	| "currentPlay"
	| "field"
	| "playByPlay"
	| "playersOnField"
	| "recordStat"
	| "rng"
	| "settings"
	| "team"
	| "updatePlayersOnField"
> &
	RulesHost<"checkPenalties" | "probMadeFieldGoal">;

const FIELD_GOAL_DISTANCE_YARDS_ADDED_FROM_SCRIMMAGE = 17;

const MAX_FIELD_GOAL_PROB = 0.99;

export const probMadeFieldGoal = (
	sim: FieldGoalHost,
	kickerInput?: PlayerGameSim,
	scrimmage: number = sim.field.scrimmage,
	accuracyFactor: number = sim.settings.fgAccuracyFactor,
) => {
	const kicker =
		kickerInput ?? sim.team[sim.field.o].depth.K.find((p) => !p.injured);
	if (!kicker) {
		// Would take an absurd amount of injuries to get here, but technically possible
		return 0;
	}

	// Kickers with strong/weak legs effectively have adjusted distances: -5 yds for 100, +15 yds for 0
	const distance =
		100 -
		scrimmage +
		FIELD_GOAL_DISTANCE_YARDS_ADDED_FROM_SCRIMMAGE -
		(kicker.compositeRating.kickingPower - 0.75) * 20;
	const baseProb = Math.min(
		baseFieldGoalProb(distance) * accuracyFactor,
		MAX_FIELD_GOAL_PROB,
	);

	// Accurate kickers get a boost. Max boost is the min of (.1, (1-baseProb)/2, and baseProb/2)
	const baseBoost = (kicker.compositeRating.kickingAccuracy - 0.7) / 3;
	const boost = Math.min(baseBoost, (1 - baseProb) / 2, baseProb / 2);

	return baseProb + boost;
};

type FieldGoalPlayType = "extraPoint" | "fieldGoal" | "fieldGoalLate";

const addKickEvents = (
	sim: FieldGoalHost,
	playType: FieldGoalPlayType,
	kicker: PlayerGameSim,
	made: boolean,
	distance: number,
) => {
	if (playType === "extraPoint") {
		sim.currentPlay.addEvent({
			type: "xp",
			p: kicker,
			made,
			distance,
		});
		return;
	}
	sim.currentPlay.addEvent({
		type: "fg",
		p: kicker,
		made,
		distance,
		late: playType === "fieldGoalLate",
	});

	if (!made) {
		sim.currentPlay.addEvent({
			type: "possessionChange",
			subtype: "missedFg",
			yds: -7,
		});
	}
};

const logKickResult = (
	sim: FieldGoalHost,
	extraPoint: boolean,
	kicker: PlayerGameSim,
	made: boolean,
	distance: number,
) => {
	sim.playByPlay.logEvent({
		type: extraPoint ? "extraPoint" : "fieldGoal",
		clock: sim.clockState.clock,
		made,
		names: [kicker.name],
		t: sim.field.o,
		yds: distance,
	});
};

export const doFieldGoal = (
	sim: FieldGoalHost,
	playType: FieldGoalPlayType,
) => {
	sim.updatePlayersOnField("fieldGoal");

	const extraPoint = playType === "extraPoint";
	const distance =
		100 - sim.field.scrimmage + FIELD_GOAL_DISTANCE_YARDS_ADDED_FROM_SCRIMMAGE;
	const kicker = getTopPlayerOnField(sim, sim.field.o, "K");

	sim.playByPlay.logEvent({
		type: extraPoint ? "extraPointAttempt" : "fieldGoalAttempt",
		clock: sim.clockState.clock,
		names: [kicker.name],
		t: sim.field.o,
		yds: distance,
	});

	if (!extraPoint) {
		const penInfo = sim.rules.checkPenalties("beforeSnap");

		if (penInfo) {
			return 0;
		}
	}

	const made = sim.rng() < sim.rules.probMadeFieldGoal(kicker);
	const dt = extraPoint ? 0 : drawFieldGoalSeconds(sim.rng);
	if (!extraPoint) {
		sim.rules.checkPenalties("fieldGoal");
	}

	addKickEvents(sim, playType, kicker, made, distance);
	logKickResult(sim, extraPoint, kicker, made, distance);

	return dt;
};

export const doShootoutShot = (sim: FieldGoalHost, t: TeamNum) => {
	sim.field.o = t;
	sim.field.d = t === 0 ? 1 : 0;

	sim.updatePlayersOnField("fieldGoal");

	const distance = 50;

	const p = getTopPlayerOnField(sim, sim.field.o, "K");
	sim.field.scrimmage =
		distance + FIELD_GOAL_DISTANCE_YARDS_ADDED_FROM_SCRIMMAGE;

	// Don't let it ever be 0% or 100%
	const probMake = clamp(sim.rules.probMadeFieldGoal(p), 0.01, 0.99);

	const made = sim.rng() < probMake;

	sim.recordStat(t, undefined, "sAtt");
	if (made) {
		sim.recordStat(t, undefined, "sPts");
	}

	sim.playByPlay.logEvent({
		type: "shootoutShot",
		t,
		names: [p.name],
		made,
		att: sim.team[t].stat.sAtt ?? 0,
		yds: distance,
		clock: sim.clockState.clock,
	});
};
