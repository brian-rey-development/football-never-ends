import { truncGaussWith, randIntWith } from "@fne/kernel";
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

const RETURN_YARDS_PER_SECOND = 8;
const AVERAGE_PUNT = 50;
const PUNT_SIGMA = 8;
const BREAKAWAY_SCALE = 0.06;
// A perfect leg gains 6 yards, the weakest loses 14
const POWER_BASELINE = 0.7;
const POWER_YARDS = 20;

// Near the end zone the punter aims to pin the returner inside the 20 rather than kick it through
const drawPuntDistance = (sim: PuntHost, punter: Punter) => {
	const { scrimmage } = sim.field;
	const adjustment =
		(punter.compositeRating.puntingPower - POWER_BASELINE) * POWER_YARDS;
	const distance = Math.round(
		truncGaussWith(sim.rng, AVERAGE_PUNT + adjustment, PUNT_SIGMA, 25, 90),
	);
	if (
		scrimmage + distance >= 100 &&
		sim.rng() < punter.compositeRating.puntingAccuracy ** 1.5 * 0.95
	) {
		return randIntWith(sim.rng, 99, Math.max(81, scrimmage)) - scrimmage;
	}
	return distance;
};

const drawReturnLength = (sim: PuntHost, returner: Punter) => {
	const meanYds = 4 + 10 * returner.compositeRating.rushing;
	let ydsRaw = Math.round(truncGaussWith(sim.rng, meanYds, 10, -10, 109));
	if (sim.rng() < returner.compositeRating.speed ** 3 * BREAKAWAY_SCALE) {
		ydsRaw += randIntWith(sim.rng, 0, 109);
	}
	return boundedYdsBallCarrier(sim, Math.max(ydsRaw, 0));
};

const puntReturn = (sim: PuntHost, returner: Punter) => {
	const returnLength = drawReturnLength(sim, returner);
	const dt = Math.abs(returnLength) / RETURN_YARDS_PER_SECOND;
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
	return dt;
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
	const dt = randIntWith(sim.rng, 5, 9);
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
		return dt;
	}
	return dt + puntReturn(sim, puntReturner);
};
