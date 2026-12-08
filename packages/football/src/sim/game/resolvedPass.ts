import { randIntWith } from "@fne/kernel";
import { PLAY_SECONDS } from "../clockRules.ts";
import { DROPBACK_FUMBLE_CHANCE } from "../dropbackRates.ts";
import { personnelOf } from "../personnel.ts";
import { drawSackYards } from "../specialTeamsModel.ts";
import type { PlayerGameSim } from "../types.ts";
import { callDefense } from "./defenseCall.ts";
import { getTopPlayerOnField } from "./lineup.ts";
import { finishCatch, finishSack } from "./pass.ts";
import { type ResolvedHost, bookRun, inputOf } from "./resolvedRun.ts";
import type {
	CompleteResult,
	IncompleteResult,
	InterceptionResult,
	PlayResolver,
	SackResult,
	SnapResult,
	ThrowawayResult,
} from "./resolver.ts";
import { addTackle } from "./tackle.ts";
import { doFumble, doInterception } from "./turnovers.ts";

type Thrown =
	| CompleteResult
	| IncompleteResult
	| InterceptionResult
	| ThrowawayResult;

const addThrow = (sim: ResolvedHost, result: Thrown, playYds: number) => {
	const aimed = result.kind === "throwaway" ? undefined : result;
	sim.rules.checkPenalties("pass", {
		ballCarrier: aimed?.target ?? result.qb,
		playYds,
		incompletePass: result.kind === "incomplete" || result.kind === "throwaway",
	});
	sim.currentPlay.addEvent({
		type: "pss",
		qb: result.qb,
		target: aimed?.target,
		defender: aimed?.defender,
		airYds: aimed?.airYds,
	});
};

const bookIncompletion = (
	sim: ResolvedHost,
	result: IncompleteResult | ThrowawayResult,
) => {
	const aimed = result.kind === "incomplete" ? result : undefined;
	const yds = aimed?.airYds ?? 0;
	addThrow(sim, result, yds);
	const defender = aimed?.defended ? aimed.defender : undefined;
	sim.currentPlay.addEvent({ type: "pssInc", defender });
	sim.playByPlay.logEvent({
		type: "passIncomplete",
		clock: sim.clockState.clock,
		names: aimed ? [result.qb.name, aimed.target.name] : [result.qb.name],
		t: sim.field.o,
		yds,
		airYds: aimed?.airYds,
		loc: result.loc,
	});
	return Math.abs(yds) / PLAY_SECONDS.dropback.yardsPerSecond;
};

const bookCatch = (sim: ResolvedHost, result: CompleteResult, dt: number) => {
	const yds = sim.currentPlay.boundedYds(result.yds);
	addThrow(sim, result, yds);
	return finishCatch(sim, {
		...result,
		yds,
		dt: dt + Math.abs(yds) / PLAY_SECONDS.dropback.yardsPerSecond,
		tackle: () => addTackle(sim, result.tacklers, yds < 0),
	});
};

const bookInterception = (sim: ResolvedHost, result: InterceptionResult) => {
	const { qb, defender, airYds } = result;
	addThrow(sim, result, airYds);
	return doInterception(sim, qb, airYds, defender, airYds, result);
};

const bookSack = (sim: ResolvedHost, result: SackResult) =>
	finishSack(sim, {
		qb: result.qb,
		p: result.sacker,
		ol: result.beaten,
		yds: sim.currentPlay.boundedYds(result.yds),
	});

const book = (sim: ResolvedHost, result: SnapResult, dt: number) => {
	switch (result.kind) {
		case "sack":
			return bookSack(sim, result);
		case "run":
			return bookRun(sim, result);
		case "complete":
			return bookCatch(sim, result, dt);
		case "interception":
			return dt + bookInterception(sim, result);
		default:
			return dt + bookIncompletion(sim, result);
	}
};

const addDropback = (
	sim: ResolvedHost,
	qb: PlayerGameSim,
	pbw: SnapResult["blocks"],
) => {
	const { o, d } = sim.field;
	sim.currentPlay.addEvent({ type: "dropback", qb, pbw });
	sim.playByPlay.logEvent({
		type: "dropback",
		clock: sim.clockState.clock,
		names: [qb.name],
		t: o,
		personnel: personnelOf(sim.playersOnField[o], sim.playersOnField[d]),
	});
};

// Ball security stays GameSim's, so the strip in the pocket is drawn before the field is asked
const fumbledInPocket = (sim: ResolvedHost, qb: PlayerGameSim) =>
	sim.rng() < DROPBACK_FUMBLE_CHANCE && sim.rng() < sim.rules.probFumble(qb);

export const doResolvedPass = (sim: ResolvedHost, resolver: PlayResolver) => {
	sim.updatePlayersOnField("pass");
	if (sim.rules.checkPenalties("beforeSnap")) {
		return 0;
	}
	const call = callDefense(sim);
	const passer = getTopPlayerOnField(sim, sim.field.o, "QB");
	const { min, max } = PLAY_SECONDS.dropback;
	const dt = randIntWith(sim.rng, min, max);
	if (fumbledInPocket(sim, passer)) {
		addDropback(sim, passer, new Map());
		const yds = sim.currentPlay.boundedYds(drawSackYards(sim.rng));
		return dt + doFumble(sim, passer, yds, "dropback");
	}
	const result = resolver(inputOf(sim, "pass", call));
	addDropback(sim, passer, result.blocks);
	return book(sim, result, dt);
};
