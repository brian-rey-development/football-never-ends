import { randIntWith } from "@fne/kernel";
import {
	drawPuntDistance as drawNflPuntDistance,
	drawPuntSeconds,
	drawReturnYards,
} from "../../specialTeamsModel.ts";
import { boundedYdsBallCarrier } from "../goDown.ts";
import type { GameSimHost, RulesHost } from "../host.ts";
import { getTopPlayerOnField } from "../lineup.ts";
import { doTackle } from "../tackle.ts";

export type PuntHost = Pick<
	GameSimHost,
	| "allStarGame"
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

type Punter = ReturnType<typeof getTopPlayerOnField>;

// A perfect leg gains 6 yards, the weakest loses 14
export const POWER_BASELINE = 0.7;
export const POWER_YARDS = 20;
// A punt aimed to pin the returner is downed between the 1 and the 19
export const PIN_SPOT = { deepest: 99, shallowest: 81 } as const;

// Near the end zone the punter aims to pin the returner inside the 20 rather than kick it through
const drawPuntDistance = (sim: PuntHost, punter: Punter) => {
	const { scrimmage } = sim.field;
	const adjustment =
		(punter.compositeRating.puntingPower - POWER_BASELINE) * POWER_YARDS;
	const distance = Math.round(drawNflPuntDistance(sim.rng) + adjustment);
	if (
		scrimmage + distance >= 100 &&
		sim.rng() < punter.compositeRating.puntingAccuracy ** 1.5 * 0.95
	) {
		return (
			randIntWith(
				sim.rng,
				PIN_SPOT.deepest,
				Math.max(PIN_SPOT.shallowest, scrimmage),
			) - scrimmage
		);
	}
	return distance;
};

const drawReturnLength = (sim: PuntHost, returner: Punter) =>
	boundedYdsBallCarrier(
		sim,
		drawReturnYards("punt", sim.rng, returner.compositeRating),
	);

const puntReturn = (sim: PuntHost, returner: Punter) => {
	const returnLength = drawReturnLength(sim, returner);
	sim.rules.checkPenalties("puntReturn", {
		ballCarrier: returner,
		playYds: returnLength,
	});
	const { td } = sim.currentPlay.addEvent({
		type: "pr",
		p: returner,
		yds: returnLength,
	});
	if (td) {
		sim.currentPlay.addEvent({ type: "prTD", p: returner });
	} else {
		doTackle(sim, { ydsFromScrimmage: undefined });
	}
	sim.playByPlay.logEvent({
		type: "puntReturn",
		clock: sim.clockState.clock,
		names: [returner.name],
		t: sim.currentPlay.state.current.o,
		td,
		yds: returnLength,
		totalPrTD: sim.allStarGame
			? undefined
			: returner.seasonStats["prTD"] + returner.stat["prTD"],
	});
	return returnLength;
};

// A foul before the snap ends the play there
const lineUpToPunt = (sim: PuntHost) => {
	sim.playByPlay.logEvent({
		type: "puntTeam",
		clock: sim.clockState.clock,
		t: sim.field.o,
	});
	sim.updatePlayersOnField("punt");
	return !sim.rules.checkPenalties("beforeSnap");
};

export const doPunt = (sim: PuntHost) => {
	if (!lineUpToPunt(sim)) {
		return 0;
	}
	const punter = getTopPlayerOnField(sim, sim.field.o, "P");
	const puntReturner = getTopPlayerOnField(sim, sim.field.d, "PR");
	const distance = drawPuntDistance(sim, punter);
	sim.rules.checkPenalties("punt");
	const yds = Math.min(distance, 109 - sim.field.scrimmage);
	const { touchback } = sim.currentPlay.addEvent({ type: "p", p: punter, yds });
	sim.playByPlay.logEvent({
		type: "punt",
		clock: sim.clockState.clock,
		names: [punter.name],
		t: sim.field.o,
		touchback,
		yds: distance,
	});
	sim.currentPlay.addEvent({
		type: "possessionChange",
		subtype: "punt",
		yds: 0,
	});
	if (touchback) {
		sim.currentPlay.addEvent({ type: "touchbackPunt", p: punter });
		return drawPuntSeconds(0, sim.rng);
	}
	return drawPuntSeconds(puntReturn(sim, puntReturner), sim.rng);
};
