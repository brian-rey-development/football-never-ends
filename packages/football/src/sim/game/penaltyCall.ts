import { shuffleInPlace, randIntWith, keys, choiceWith } from "@fne/kernel";
import { penaltiesByPlayType } from "../penalties.ts";
import type { PenaltyPlayType, PlayerGameSim } from "../types.ts";
import type { GameSimHost } from "./host.ts";
import { pickPlayer } from "./lineup.ts";

export type PenaltyCallHost = Pick<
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
>;

type Penalty = (typeof penaltiesByPlayType)[PenaltyPlayType][number];

type PlayContext = {
	playType: PenaltyPlayType;
	playYds: number;
	incompletePass: boolean;
	scrimmage: number;
};

type PenaltyOptions = {
	ballCarrier?: PlayerGameSim;
	incompletePass?: boolean;
	playYds?: number;
};

// At most 2 penalties on a play, otherwise choosing which to accept would need each coach to anticipate the other's choice
const MAX_PENALTIES_PER_PLAY = 2;
const ONE_YARD_LINE = 99;
// On kickoff returns, penalties are very unlikely to occur extremely deep
const DEEPEST_KICKOFF_RETURN_SPOT = 10;
// and one drawn that deep moves at least this far up the return
export const DEEP_RETURN_FOUL_SHIFT = 10;

const committingTeam = (sim: PenaltyCallHost, { side }: Penalty) => {
	const { current } = sim.currentPlay.state;
	return side === "offense" ? current.o : current.d;
};

const penaltyChance = (sim: PenaltyCallHost, pen: Penalty) =>
	pen.probPerPlay *
	sim.settings.foulRateFactor *
	(sim.team[committingTeam(sim, pen)].penaltyFactor ?? 1);

const drawPenalties = (
	sim: PenaltyCallHost,
	playType: PenaltyPlayType,
	max: number,
) => {
	const called = penaltiesByPlayType[playType].filter(
		(pen) => sim.rng() < penaltyChance(sim, pen),
	);
	if (called.length <= max) {
		return called;
	}
	shuffleInPlace(called, sim.rng);
	return called.slice(0, max);
};

const isReturnPlay = ({ playType }: PlayContext) =>
	playType === "kickoffReturn" || playType === "puntReturn";

const isTackOn = (pen: Penalty, context: PlayContext) =>
	(pen.tackOn && context.playYds > 0 && !context.incompletePass) ||
	(isReturnPlay(context) && pen.side === "defense");

// An offensive spot foul is past the line of scrimmage but never in its own end zone, where safeties get tangled, and a defensive one can be anywhere up to the ball
const drawFoulSpot = (
	sim: PenaltyCallHost,
	pen: Penalty,
	context: PlayContext,
) => {
	const { playYds, scrimmage } = context;
	if (pen.side === "offense" && playYds > 0) {
		const spotYds = randIntWith(sim.rng, 1, playYds);
		return spotYds + scrimmage < 1 ? 1 - scrimmage : spotYds;
	}
	if (pen.side === "defense" && !isReturnPlay(context)) {
		return randIntWith(sim.rng, 0, playYds);
	}
	return undefined;
};

const spotYdsOf = (
	sim: PenaltyCallHost,
	pen: Penalty,
	context: PlayContext,
	tackOn: boolean,
) => {
	const isSpotFoul =
		pen.spotFoul || (isReturnPlay(context) && pen.side === "offense");
	if (!isSpotFoul || tackOn) {
		return tackOn ? context.playYds : undefined;
	}
	const spotYds = drawFoulSpot(sim, pen, context);
	if (
		spotYds !== undefined &&
		context.playType === "kickoffReturn" &&
		spotYds + context.scrimmage <= DEEPEST_KICKOFF_RETURN_SPOT
	) {
		return (
			spotYds + randIntWith(sim.rng, DEEP_RETURN_FOUL_SHIFT, context.playYds)
		);
	}
	return spotYds;
};

const capAtOneYardLine = (drawn: number | undefined, scrimmage: number) =>
	drawn !== undefined && drawn + scrimmage > ONE_YARD_LINE
		? ONE_YARD_LINE - scrimmage
		: drawn;

const penaltyInfoOf = (
	sim: PenaltyCallHost,
	pen: Penalty,
	context: PlayContext,
) => {
	const tackOn = isTackOn(pen, context);
	const spotYds = capAtOneYardLine(
		spotYdsOf(sim, pen, context, tackOn),
		context.scrimmage,
	);
	return {
		automaticFirstDown: !!pen.automaticFirstDown,
		name: pen.name,
		penYds: pen.yds,
		posOdds: pen.posOdds,
		spotYds,
		t: committingTeam(sim, pen),
		tackOn,
	};
};

type PenaltyInfo = ReturnType<typeof penaltyInfoOf>;

// The flagged player plays a position the foul is drawn for, or anyone on the field when none is. Ideally a foul marked notBallCarrier would also skip the ball carrier
const culpritOf = (sim: PenaltyCallHost, { posOdds, t }: PenaltyInfo) => {
	if (posOdds === undefined) {
		return undefined;
	}
	const forPenalty = keys(posOdds);
	const positions = keys(sim.playersOnField[t]).filter((pos) =>
		forPenalty.includes(pos),
	);
	let p: PlayerGameSim | undefined;
	if (positions.length > 0) {
		// Every position here has odds, since it was kept for being in posOdds
		const pos = choiceWith(sim.rng, positions, (pos2) => posOdds[pos2] ?? 0);
		const players = sim.playersOnField[t][pos];
		if (players !== undefined && players.length > 0) {
			p = choiceWith(sim.rng, players);
		}
	}
	return p ?? pickPlayer(sim, t);
};

const flag = (sim: PenaltyCallHost, info: PenaltyInfo) => {
	sim.currentPlay.addEvent({
		type: "penalty",
		p: culpritOf(sim, info),
		automaticFirstDown: info.automaticFirstDown,
		name: info.name,
		penYds: info.penYds,
		spotYds: info.spotYds,
		t: info.t,
		tackOn: info.tackOn,
	});
	sim.playByPlay.logEvent({ type: "flag", clock: sim.clockState.clock });
};

// Called before the ball moves, since a spot foul is enforced differently. No penalties during a two-point try, which cannot be replayed yet
export const checkPenalties = (
	sim: PenaltyCallHost,
	playType: PenaltyPlayType,
	{ incompletePass = false, playYds = 0 }: PenaltyOptions = {},
): boolean => {
	const { current } = sim.currentPlay.state;
	const max = MAX_PENALTIES_PER_PLAY - sim.currentPlay.numPenalties;
	if (current.twoPointConversionTeam !== undefined || max <= 0) {
		return false;
	}
	const called = drawPenalties(sim, playType, max);
	if (called.length === 0) {
		return false;
	}
	const context = {
		playType,
		playYds,
		incompletePass,
		scrimmage: current.scrimmage,
	};
	const infos = called.map((pen) => penaltyInfoOf(sim, pen, context));
	for (const info of infos) {
		flag(sim, info);
	}
	return true;
};
