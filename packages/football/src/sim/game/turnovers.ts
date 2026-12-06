import { truncGaussWith, randIntWith } from "@fne/kernel";
import type { TeamNum } from "../../playByPlay.ts";
import { drawPassLocation } from "../playLocation.ts";
import type { PlayerGameSim } from "../types.ts";
import { boundedYdsBallCarrier } from "./goDown.ts";
import type { GameSimHost, RulesHost } from "./host.ts";
import { pickPlayer } from "./lineup.ts";
import { doTackle, playKey } from "./tackle.ts";

export type TurnoversHost = Pick<
	GameSimHost,
	| "allStarGame"
	| "clockState"
	| "compositeScale"
	| "composites"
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
> &
	RulesHost<"probForgetToGoDown" | "probFumble">;

// Only apples to default ratings leagues
const AVERAGE_TACKLING_COMPOSITE = 0.56;

export const probFumble = (sim: TurnoversHost, p: PlayerGameSim) => {
	const { o } = sim.currentPlay.state.current;
	const offenseHasBall =
		sim.playersOnField[o].QB ||
		sim.playersOnField[o].RB ||
		sim.playersOnField[o].P ||
		sim.playersOnField[o].K;
	let tacklingFactor;
	if (!offenseHasBall) {
		// Offense is on defense, after a turnover
		tacklingFactor = 0.5;
	} else {
		tacklingFactor =
			(sim.composites.defense.tackling / AVERAGE_TACKLING_COMPOSITE) ** 2;
	}

	return (
		0.0125 *
		(1.5 - p.compositeRating.ballSecurity) *
		sim.settings.fumbleFactor *
		tacklingFactor
	);
};

const logFumble = (
	sim: TurnoversHost,
	pFumbled: PlayerGameSim,
	pForced: PlayerGameSim,
	o: TeamNum,
) => {
	sim.playByPlay.logEvent({
		type: "fumble",
		clock: sim.clockState.clock,
		names: [pFumbled.name, pForced.name],
		totalFmb: sim.allStarGame
			? undefined
			: pFumbled.seasonStats["fmb"] + pFumbled.stat["fmb"],
		totalDefFmbFrc: sim.allStarGame
			? undefined
			: pForced.seasonStats["defFmbFrc"] + pForced.stat["defFmbFrc"],
		t: o,
	});
};

const drawFumbleReturnYds = (sim: TurnoversHost, lost: boolean) => {
	let ydsRaw = Math.round(truncGaussWith(sim.rng, 2, 6, -5, 15));

	if (sim.rng() < (lost ? 0.01 : 0.0001)) {
		ydsRaw += randIntWith(sim.rng, 0, 109);
	}

	return ydsRaw;
};

type FumbleRecoveryOutcome = {
	safety: boolean;
	td: boolean;
	touchback: boolean;
};

// Returns true when the recovering player fumbles again
const resolveFumbleRecovery = (
	sim: TurnoversHost,
	pRecovered: PlayerGameSim,
	{ safety, td, touchback }: FumbleRecoveryOutcome,
) => {
	if (touchback) {
		return false;
	}
	if (td) {
		sim.currentPlay.addEvent({ type: "fmbTD", p: pRecovered });
		return false;
	}
	if (safety) {
		doSafety(sim);
		return false;
	}
	if (sim.rng() < sim.rules.probFumble(pRecovered)) {
		return true;
	}
	doTackle(sim, { ydsFromScrimmage: undefined });
	return false;
};

const forceFumble = (
	sim: TurnoversHost,
	pFumbled: PlayerGameSim,
	spotYds: number,
) => {
	const { o, d } = sim.currentPlay.state.current;
	const pForced = pickPlayer(sim, d, "tackling");
	sim.currentPlay.addEvent({ type: "fmb", pFumbled, pForced, yds: spotYds });

	logFumble(sim, pFumbled, pForced, o);

	const lost = sim.rng() > 0.5;
	const tRecovered = lost ? d : o;
	const pRecovered = pickPlayer(sim, tRecovered);
	return { lost, tRecovered, pRecovered };
};

type FumbleRecoveryLog = FumbleRecoveryOutcome & {
	lost: boolean;
	tRecovered: TeamNum;
	pRecovered: PlayerGameSim;
	yds: number;
	spotYds: number;
};

const logFumbleRecovery = (sim: TurnoversHost, log: FumbleRecoveryLog) => {
	sim.playByPlay.logEvent({
		type: "fumbleRecovery",
		clock: sim.clockState.clock,
		lost: log.lost,
		names: [log.pRecovered.name],
		safety: log.safety,
		t: log.tRecovered,
		td: log.td,
		touchback: log.touchback,
		twoPointConversionTeam: sim.twoPointConversionTeam,
		yds: log.yds,
		ydsBefore: log.spotYds,
	});
};

const addFumbleRecovery = (
	sim: TurnoversHost,
	{
		pFumbled,
		pRecovered,
		lost,
	}: { pFumbled: PlayerGameSim; pRecovered: PlayerGameSim; lost: boolean },
	ydsRaw: number,
) => {
	if (lost) {
		sim.currentPlay.addEvent({
			type: "possessionChange",
			subtype: "turnover",
			yds: 0,
		});
	}

	const yds = boundedYdsBallCarrier(sim, ydsRaw);

	const { safety, td, touchback } = sim.currentPlay.addEvent({
		type: "fmbRec",
		pFumbled,
		pRecovered,
		yds,
		lost,
	});
	return { yds, safety, td, touchback };
};

export const doFumble = (
	sim: TurnoversHost,
	pFumbled: PlayerGameSim,
	spotYds: number,
) => {
	const { lost, tRecovered, pRecovered } = forceFumble(sim, pFumbled, spotYds);

	const ydsRaw = drawFumbleReturnYds(sim, lost);
	const recovery = addFumbleRecovery(
		sim,
		{ pFumbled, pRecovered, lost },
		ydsRaw,
	);

	let dt = Math.abs(recovery.yds) / 6;

	const fumble = resolveFumbleRecovery(sim, pRecovered, recovery);
	logFumbleRecovery(sim, {
		...recovery,
		lost,
		tRecovered,
		pRecovered,
		spotYds,
	});

	if (fumble) {
		dt += doFumble(sim, pRecovered, 0);
	}

	return dt;
};

const logInterception = (
	sim: TurnoversHost,
	qb: PlayerGameSim,
	ydsPass: number,
	p: PlayerGameSim,
	airYds?: number,
) => {
	sim.playByPlay.logEvent({
		type: "interception",
		clock: sim.clockState.clock,
		names: [p.name],
		totalDefInt: sim.allStarGame
			? undefined
			: p.seasonStats["defInt"] + p.stat["defInt"] + 1,
		totalPssInt: sim.allStarGame
			? undefined
			: qb.seasonStats["pssInt"] + qb.stat["pssInt"] + 1,
		t: sim.currentPlay.state.current.d,
		twoPointConversionTeam: sim.twoPointConversionTeam,
		yds: ydsPass,
		airYds,
		loc: drawPassLocation(playKey(sim, ydsPass), "interception", airYds),
	});
};

// Returns true when the intercepting player fumbles the return
const resolveInterceptionReturn = (
	sim: TurnoversHost,
	p: PlayerGameSim,
	{ td, touchback }: Pick<FumbleRecoveryOutcome, "td" | "touchback">,
) => {
	if (touchback) {
		sim.currentPlay.addEvent({ type: "touchbackInt" });
		return false;
	}
	if (td) {
		sim.currentPlay.addEvent({ type: "intTD", p });
		return false;
	}
	if (sim.rng() < sim.rules.probFumble(p)) {
		return true;
	}
	doTackle(sim, { ydsFromScrimmage: undefined });
	return false;
};

const drawInterceptionReturnYds = (sim: TurnoversHost) => {
	let ydsRaw = Math.round(truncGaussWith(sim.rng, 4, 6, -5, 15));

	if (sim.rng() < 0.075) {
		ydsRaw += randIntWith(sim.rng, 0, 109);
	}

	return ydsRaw;
};

const logInterceptionReturn = (
	sim: TurnoversHost,
	p: PlayerGameSim,
	{ td, touchback, yds }: { td: boolean; touchback: boolean; yds: number },
) => {
	sim.playByPlay.logEvent({
		type: "interceptionReturn",
		clock: sim.clockState.clock,
		names: [p.name],
		t: sim.currentPlay.state.current.o,
		td,
		touchback,
		twoPointConversionTeam: sim.twoPointConversionTeam,
		yds,
	});
};

export const doInterception = (
	sim: TurnoversHost,
	qb: PlayerGameSim,
	ydsPass: number,
	p: PlayerGameSim,
	airYds?: number,
) => {
	logInterception(sim, qb, ydsPass, p, airYds);

	sim.currentPlay.addEvent({
		type: "possessionChange",
		subtype: "turnover",
		yds: ydsPass,
	});

	const yds = boundedYdsBallCarrier(sim, drawInterceptionReturnYds(sim));
	let dt = Math.abs(yds) / 8;

	const { td, touchback } = sim.currentPlay.addEvent({
		type: "int",
		qb,
		defender: p,
		ydsReturn: yds,
	});

	const fumble = resolveInterceptionReturn(sim, p, { td, touchback });

	logInterceptionReturn(sim, p, { td, touchback, yds });

	if (fumble) {
		dt += doFumble(sim, p, 0);
	}

	return dt;
};

export const doSafety = (sim: TurnoversHost, p?: PlayerGameSim) => {
	if (!p) {
		p = pickPlayer(
			sim,
			sim.field.d,
			sim.rng() < 0.5 ? "passRushing" : "runStopping",
		);
	}

	sim.currentPlay.addEvent({
		type: "defSft",
		p,
	});
};
