import type { Ai, Entity, GameState, ScrimPlay } from "../types.ts";
import type { SnapBlock } from "./types.ts";

// ESPN's pass block win window
const PASS_BLOCK_SECONDS = 2.5;

const isBlockJob = (ai: Ai | null | undefined): boolean => {
	if (!ai) {
		return false;
	}
	if (ai.type === "passblock" || ai.type === "runblock") {
		return true;
	}
	return ai.type === "goto" && isBlockJob(ai.then);
};

const passBlocks = (blockers: Entity[], play: ScrimPlay): SnapBlock[] => {
	const until = Math.min(
		play.releasedAt ?? play.scrambleAt ?? play.t,
		PASS_BLOCK_SECONDS,
	);
	const beaten = new Set(
		(play.sheds ?? []).filter((s) => s.at <= until).map((s) => s.blocker),
	);
	return blockers.map((e) => ({ id: e.info!.id, won: !beaten.has(e) }));
};

const holding = (blockers: Entity[]): SnapBlock[] =>
	blockers.map((e) => ({ id: e.info!.id, won: e.engaging !== null }));

type AtLine = { z: number; blocks: SnapBlock[] };

const reachedLine = (
	state: GameState,
	play: ScrimPlay,
	blockers: Entity[],
): AtLine | undefined => {
	const carrier = state.ball.carrier;
	if (!carrier || carrier === play.qb || carrier.team !== play.off) {
		return undefined;
	}
	return carrier.x * play.d >= play.los * play.d
		? { z: carrier.z, blocks: holding(blockers) }
		: undefined;
};

// Run blocks are judged when the carrier reaches the line, so the snap has to be watched as it unfolds
export const watchSnap = (state: GameState, play: ScrimPlay) => {
	const blockers = state.ents.filter(
		(e) => e.team === play.off && isBlockJob(e.ai),
	);
	let atLine: AtLine | undefined;
	const observe = () => {
		atLine ??= reachedLine(state, play, blockers);
	};
	const blocks = (): SnapBlock[] =>
		play.kind === "pass"
			? passBlocks(blockers, play)
			: (atLine?.blocks ?? holding(blockers));
	return { observe, blocks, crossedAt: () => atLine?.z };
};

export type SnapWatch = ReturnType<typeof watchSnap>;
