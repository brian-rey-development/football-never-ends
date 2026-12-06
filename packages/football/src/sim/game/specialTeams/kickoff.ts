import {
	drawKickoffLanding,
	drawKickoffReturnSeconds,
	drawOnsideLanding,
	drawOnsideSeconds,
	drawReturnYards,
	KICKOFF_TOUCHBACK_RATE,
	ONSIDE_RECOVERY_RATE,
} from "../../specialTeamsModel.ts";
import { boundedYdsBallCarrier } from "../goDown.ts";
import type { GameSimHost, RulesHost } from "../host.ts";
import { getTopPlayerOnField, pickPlayer } from "../lineup.ts";
import { doTackle } from "../tackle.ts";

export type KickoffHost = Pick<
	GameSimHost,
	| "allStarGame"
	| "awaitingAfterSafety"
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
	RulesHost<"checkPenalties" | "probForgetToGoDown">;

// Probability that a kickoff should be an onside kick
export const probOnside = (sim: KickoffHost) => {
	if (sim.awaitingAfterSafety) {
		return 0;
	}

	// Random onside kick, but never in the 4th quarter because some of those could be really stupid
	if (sim.team[0].stat.ptsQtrs.length < sim.settings.numPeriods) {
		return 0.001 * sim.settings.onsideFactor;
	}

	// Does game situation dictate an onside kick in the 4th quarter?
	if (sim.team[0].stat.ptsQtrs.length !== sim.settings.numPeriods) {
		return 0;
	}

	const numScoresDown = Math.ceil(
		(sim.team[sim.field.d].stat.pts - sim.team[sim.field.o].stat.pts) / 8,
	);

	if (numScoresDown <= 0 || numScoresDown >= 4) {
		// Either winning, or being blown out so there's no point
		return 0;
	}

	if (sim.clockState.clock < 2) {
		return 1;
	}

	if (numScoresDown >= 2 && sim.clockState.clock < 2.5) {
		return 0.9;
	}

	if (numScoresDown >= 3 && sim.clockState.clock < 3.5) {
		return 0.8;
	}

	if (numScoresDown >= 2 && sim.clockState.clock < 5) {
		return numScoresDown / 20;
	}

	return 0;
};

type Kicker = ReturnType<typeof getTopPlayerOnField>;

export const WEAK_LEG = 0.7;
export const WEAK_LEG_MAX_PENALTY = 30;
// A free kick after a safety comes from the kicking team's 20, 15 yards behind a kickoff
const FREE_KICK_YARDS_BEHIND = 15;
// nflverse logs a touchback as a kick to the goal line
const TOUCHBACK_KICK_TO = 0;

const tackleOrScore = (sim: KickoffHost, p: Kicker, td: boolean) => {
	if (td) {
		sim.currentPlay.addEvent({ type: "krTD", p });
	} else {
		doTackle(sim, { ydsFromScrimmage: undefined });
	}
};

// A failed onside kick is the receiving team's ball, usually right where they fall on it
const onsideRecoveryYds = (sim: KickoffHost) => {
	sim.currentPlay.addEvent({
		type: "possessionChange",
		subtype: "kickoff",
		yds: 0,
	});
	return boundedYdsBallCarrier(sim, drawReturnYards("onside", sim.rng));
};

const onsideKick = (sim: KickoffHost, kicker: Kicker) => {
	const dt = drawOnsideSeconds(sim.rng);
	const kickTo = drawOnsideLanding(sim.rng);
	sim.currentPlay.addEvent({ type: "onsideKick", p: kicker, kickTo });
	sim.playByPlay.logEvent({
		type: "onsideKick",
		clock: sim.clockState.clock,
		names: [kicker.name],
		t: sim.field.o,
	});
	const success =
		sim.rng() < ONSIDE_RECOVERY_RATE * sim.settings.onsideRecoveryFactor;
	const p = success
		? pickPlayer(sim, sim.field.o)
		: pickPlayer(sim, sim.field.d);
	const yds = success ? 0 : onsideRecoveryYds(sim);
	const { td } = sim.currentPlay.addEvent({
		type: "onsideKickRecovery",
		success,
		kicker,
		p,
		yds,
	});
	tackleOrScore(sim, p, td);
	sim.playByPlay.logEvent({
		type: "onsideKickRecovery",
		clock: sim.clockState.clock,
		names: [p.name],
		success,
		t: sim.currentPlay.state.current.o,
		td,
	});
	return dt;
};

const weakLegYards = (kicker: Kicker) => {
	const power = kicker.compositeRating.kickingPower;
	return power < WEAK_LEG
		? Math.round(WEAK_LEG_MAX_PENALTY * (WEAK_LEG - power))
		: 0;
};

// A weak leg lands the kick shorter, and only a kickoff, not a free kick from the 20, is kicked through the end zone at the NFL rate
const drawDeepKick = (sim: KickoffHost, kicker: Kicker) => {
	const short = weakLegYards(kicker);
	if (sim.awaitingAfterSafety) {
		const kickTo = drawKickoffLanding(sim.rng) + FREE_KICK_YARDS_BEHIND;
		return { kickTo: kickTo + short, touchback: false };
	}
	if (sim.rng() < KICKOFF_TOUCHBACK_RATE) {
		return { kickTo: TOUCHBACK_KICK_TO, touchback: true };
	}
	return { kickTo: drawKickoffLanding(sim.rng) + short, touchback: false };
};

// The returner always gets out of the end zone, or it would have been a touchback
const returnLengthOf = (sim: KickoffHost, returner: Kicker, kickTo: number) => {
	const returnLength = boundedYdsBallCarrier(
		sim,
		drawReturnYards("kickoff", sim.rng, returner.compositeRating),
	);
	return kickTo + returnLength < 1 ? 1 - kickTo : returnLength;
};

const kickReturn = (sim: KickoffHost, returner: Kicker, kickTo: number) => {
	const returnLength = returnLengthOf(sim, returner, kickTo);
	const dt = drawKickoffReturnSeconds(returnLength, sim.rng);
	sim.rules.checkPenalties("kickoffReturn", {
		ballCarrier: returner,
		playYds: returnLength,
	});
	const { td } = sim.currentPlay.addEvent({
		type: "kr",
		p: returner,
		yds: returnLength,
	});
	tackleOrScore(sim, returner, td);
	sim.playByPlay.logEvent({
		type: "kickoffReturn",
		clock: sim.clockState.clock,
		names: [returner.name],
		t: sim.currentPlay.state.current.o,
		td,
		yds: returnLength,
		totalKrTD: sim.allStarGame
			? undefined
			: returner.seasonStats["krTD"] + returner.stat["krTD"],
	});
	return dt;
};

const deepKick = (sim: KickoffHost, kicker: Kicker) => {
	const kickReturner = getTopPlayerOnField(sim, sim.field.d, "KR");
	const { kickTo, touchback } = drawDeepKick(sim, kicker);
	sim.currentPlay.addEvent({ type: "k", p: kicker, kickTo });
	sim.playByPlay.logEvent({
		type: "kickoff",
		clock: sim.clockState.clock,
		names: [kicker.name],
		t: sim.field.o,
		touchback,
		yds: kickTo,
	});
	sim.currentPlay.addEvent({
		type: "possessionChange",
		subtype: "kickoff",
		yds: 0,
	});
	if (touchback) {
		sim.currentPlay.addEvent({ type: "touchbackKick", p: kicker });
		return 0;
	}
	return kickReturn(sim, kickReturner, kickTo);
};

export const doKickoff = (sim: KickoffHost, onside: boolean = false) => {
	sim.updatePlayersOnField("kickoff");
	const kicker = getTopPlayerOnField(sim, sim.field.o, "K");
	return onside ? onsideKick(sim, kicker) : deepKick(sim, kicker);
};
