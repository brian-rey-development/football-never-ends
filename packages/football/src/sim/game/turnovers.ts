import type { TeamNum, PassLocation } from "../../playByPlay.ts";
import { drawPassLocation } from "../playLocation.ts";
import {
	drawFumbleReturnYards,
	drawReturnYards,
	fumbleLostRate,
	type FumbleContext,
} from "../specialTeamsModel.ts";
import type { PlayerGameSim } from "../types.ts";
import { boundedYdsBallCarrier } from "./goDown.ts";
import type { GameSimHost, RulesHost } from "./host.ts";
import { pickPlayer } from "./lineup.ts";
import { addTackle, doTackle, playKey } from "./tackle.ts";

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
	context: FumbleContext,
) => {
	const { o, d } = sim.currentPlay.state.current;
	const pForced = pickPlayer(sim, d, "tackling");
	sim.currentPlay.addEvent({ type: "fmb", pFumbled, pForced, yds: spotYds });

	logFumble(sim, pFumbled, pForced, o);

	const lost = sim.rng() < fumbleLostRate(context);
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

// A ball that comes loose again during a return is a return fumble, whoever first lost it
export const doFumble = (
	sim: TurnoversHost,
	pFumbled: PlayerGameSim,
	spotYds: number,
	context: FumbleContext,
) => {
	const { lost, tRecovered, pRecovered } = forceFumble(
		sim,
		pFumbled,
		spotYds,
		context,
	);

	const ydsRaw = drawFumbleReturnYards(lost, sim.rng);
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
		dt += doFumble(sim, pRecovered, 0, "return");
	}

	return dt;
};

const logInterception = (
	sim: TurnoversHost,
	qb: PlayerGameSim,
	ydsPass: number,
	p: PlayerGameSim,
	airYds?: number,
	loc?: PassLocation,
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
		loc: loc ?? drawPassLocation(playKey(sim, ydsPass), "interception", airYds),
	});
};

const tackleReturn = (
	sim: TurnoversHost,
	tacklers: readonly PlayerGameSim[] | undefined,
) => {
	if (tacklers) {
		addTackle(sim, tacklers, false);
	} else {
		doTackle(sim, { ydsFromScrimmage: undefined });
	}
};

// Returns true when the intercepting player fumbles the return
const resolveInterceptionReturn = (
	sim: TurnoversHost,
	p: PlayerGameSim,
	{ td, touchback }: Pick<FumbleRecoveryOutcome, "td" | "touchback">,
	tacklers?: readonly PlayerGameSim[],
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
	tackleReturn(sim, tacklers);
	return false;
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

type ResolvedReturn = {
	returnYds: number;
	loc: PassLocation;
	tacklers: readonly PlayerGameSim[];
};

export const doInterception = (
	sim: TurnoversHost,
	qb: PlayerGameSim,
	ydsPass: number,
	p: PlayerGameSim,
	airYds?: number,
	resolved?: ResolvedReturn,
) => {
	logInterception(sim, qb, ydsPass, p, airYds, resolved?.loc);

	sim.currentPlay.addEvent({
		type: "possessionChange",
		subtype: "turnover",
		yds: ydsPass,
	});

	// A resolved return is not clipped, or a pick in the end zone could not stay there
	const yds =
		resolved?.returnYds ??
		boundedYdsBallCarrier(sim, drawReturnYards("interception", sim.rng));
	let dt = Math.abs(yds) / 8;

	const { td, touchback } = sim.currentPlay.addEvent({
		type: "int",
		qb,
		defender: p,
		ydsReturn: yds,
	});

	const fumble = resolveInterceptionReturn(
		sim,
		p,
		{ td, touchback },
		resolved?.tacklers,
	);

	logInterceptionReturn(sim, p, { td, touchback, yds });

	if (fumble) {
		dt += doFumble(sim, p, 0, "return");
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
