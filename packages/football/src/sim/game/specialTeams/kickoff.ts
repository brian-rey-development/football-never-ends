import { randIntWith, truncGaussWith } from "@fne/kernel";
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

const RETURN_YARDS_PER_SECOND = 8;
const ONSIDE_RECOVERY = 0.1;
const ONSIDE_LONG_RETURN = 0.003;
const WEAK_LEG = 0.7;
const WEAK_LEG_MAX_PENALTY = 30;
const TOUCHBACK_KICK_TO = -10;
const TOUCHBACK_TAKEN = 0.8;
const BREAKAWAY_SCALE = 0.025;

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
	const rawLength =
		sim.rng() < ONSIDE_LONG_RETURN ? 100 : randIntWith(sim.rng, 0, 5);
	return boundedYdsBallCarrier(sim, rawLength);
};

const onsideKick = (sim: KickoffHost, kicker: Kicker) => {
	let dt = randIntWith(sim.rng, 2, 5);
	const kickTo = randIntWith(sim.rng, 40, 55);
	sim.currentPlay.addEvent({ type: "onsideKick", p: kicker, kickTo });
	sim.playByPlay.logEvent({
		type: "onsideKick",
		clock: sim.clockState.clock,
		names: [kicker.name],
		t: sim.field.o,
	});
	const success =
		sim.rng() < ONSIDE_RECOVERY * sim.settings.onsideRecoveryFactor;
	const p = success
		? pickPlayer(sim, sim.field.o)
		: pickPlayer(sim, sim.field.d);
	let yds = 0;
	if (!success) {
		yds = onsideRecoveryYds(sim);
		dt += Math.abs(yds) / RETURN_YARDS_PER_SECOND;
	}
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

// The deepest the short end of the range may be: 25 gives -15, 35 gives -5, then 2 more for every 5, up to 10
const touchbackFloor = (scrimmageTouchbackKickoff: number) => {
	const floor =
		scrimmageTouchbackKickoff < 35
			? -15 + (scrimmageTouchbackKickoff - 25)
			: -5 + ((scrimmageTouchbackKickoff - 35) * 2) / 5;
	return Math.min(Math.round(floor), 10);
};

// A weak leg costs up to 30 yards, and a later touchback spot makes a touchback less worth kicking for
const kickToRange = (sim: KickoffHost, kicker: Kicker): [number, number] => {
	const power = kicker.compositeRating.kickingPower;
	const adjust =
		power < WEAK_LEG
			? Math.round(WEAK_LEG_MAX_PENALTY * (WEAK_LEG - power))
			: 0;
	if (sim.awaitingAfterSafety) {
		return [15 + adjust, 35 + adjust];
	}
	const range: [number, number] = [-15 + adjust, 5 + adjust];
	const touchbackSpot = sim.settings.scrimmageTouchbackKickoff;
	const floor = touchbackSpot > 25 ? touchbackFloor(touchbackSpot) : -Infinity;
	const shift = floor > range[0] ? floor - range[0] : 0;
	return [range[0] + shift, range[1] + shift];
};

// The returner always gets out of the end zone, or it would have been a touchback
const returnLengthOf = (sim: KickoffHost, returner: Kicker, kickTo: number) => {
	const meanYds = 15 + 10 * returner.compositeRating.rushing;
	let ydsRaw = Math.round(truncGaussWith(sim.rng, meanYds, 5, -10, 109));
	if (sim.rng() < returner.compositeRating.speed ** 3 * BREAKAWAY_SCALE) {
		ydsRaw += randIntWith(sim.rng, 0, 109);
	}
	const returnLength = boundedYdsBallCarrier(sim, ydsRaw);
	return kickTo + returnLength < 1 ? 1 - kickTo : returnLength;
};

const kickReturn = (sim: KickoffHost, returner: Kicker, kickTo: number) => {
	const returnLength = returnLengthOf(sim, returner, kickTo);
	const dt = Math.abs(returnLength) / RETURN_YARDS_PER_SECOND;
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
	const range = kickToRange(sim, kicker);
	const kickReturner = getTopPlayerOnField(sim, sim.field.d, "KR");
	const kickTo = randIntWith(sim.rng, ...range);
	const touchback =
		kickTo <= TOUCHBACK_KICK_TO || (kickTo < 0 && sim.rng() < TOUCHBACK_TAKEN);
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
