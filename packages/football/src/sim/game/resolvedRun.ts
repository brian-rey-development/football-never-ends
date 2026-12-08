import type { Order } from "./coaching.ts";
import { randIntWith } from "@fne/kernel";
import { PLAY_SECONDS } from "../clockRules.ts";
import type { DefensiveCall } from "../defensiveCall.ts";
import { callDefense } from "./defenseCall.ts";
import { goDownGain } from "./goDown.ts";
import type { PassHost } from "./pass.ts";
import type {
	PlayResolver,
	RunResult,
	SnapInput,
	SnapResult,
} from "./resolver.ts";
import { type RunHost, finishRun, logHandoff } from "./run.ts";
import { addTackle } from "./tackle.ts";

export type ResolvedHost = PassHost & RunHost & { order: Order | undefined };

export const inputOf = (
	sim: ResolvedHost,
	playType: SnapInput["playType"],
	defensiveCall: DefensiveCall,
): SnapInput => {
	const { o, d, scrimmage, down, toGo } = sim.field;
	return {
		playType,
		o,
		offense: sim.playersOnField[o],
		defense: sim.playersOnField[d],
		defensiveCall,
		field: { scrimmage, down, toGo },
		goDownAt: goDownGain(sim),
		called: sim.order?.snap,
	};
};

export const bookRun = (
	sim: ResolvedHost,
	result: RunResult & Pick<SnapResult, "blocks">,
) => {
	const { carrier: p, lane, scramble, outOfBounds, tacklers } = result;
	logHandoff(sim, p);
	const yds = sim.currentPlay.boundedYds(result.yds);
	const { min, max, yardsPerSecond } = PLAY_SECONDS.run;
	return finishRun(sim, {
		p,
		yds,
		dt: randIntWith(sim.rng, min, max) + Math.abs(yds) / yardsPerSecond,
		rbw: scramble ? undefined : result.blocks,
		scramble,
		lane,
		outOfBounds,
		tackle: () => addTackle(sim, tacklers, yds < 0),
	});
};

export const doResolvedRun = (sim: ResolvedHost, resolver: PlayResolver) => {
	sim.updatePlayersOnField("run");
	if (sim.rules.checkPenalties("beforeSnap")) {
		return 0;
	}
	const result = resolver(inputOf(sim, "run", callDefense(sim)));
	if (result.kind !== "run") {
		throw new Error(`A run was resolved as a ${result.kind}`);
	}
	return bookRun(sim, result);
};
