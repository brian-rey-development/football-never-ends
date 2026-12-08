import { HL } from "../core/constants.ts";
import { clamp, hyp } from "../core/math.ts";
import type { Entity, GameState, PlayResult, ScrimPlay } from "../types.ts";
import type { SnapWatch } from "./blocks.ts";
import type { SnapEnd, SnapKind, SnapOutcome, SnapSetup } from "./types.ts";

const FIELD_YARDS = 100;

type Finished = {
	setup: SnapSetup;
	state: GameState;
	play: ScrimPlay;
	result: PlayResult;
};

const gainTo = (play: ScrimPlay, x: number): number =>
	Math.round(x * play.d - play.los * play.d);

const kindOf = ({ play, result }: Finished): SnapKind => {
	if (play.kind === "run") {
		return "run";
	}
	if (play.turnover) {
		return "interception";
	}
	if (play.caught) {
		return "complete";
	}
	if (play.thrown) {
		return play.target ? "incomplete" : "throwaway";
	}
	const gain = gainTo(play, result.x!);
	return gain < 0 || (!play.scramble && gain === 0) ? "sack" : "scramble";
};

// Crossing a goal line decides the score, so a rounded gain can never claim or hide one
const spotted = ({ setup, play, result }: Finished) => {
	const x = result.x! * play.d;
	const toGoal = FIELD_YARDS - setup.yardLine;
	// The tackle can land a step past where the carrier meant to go down
	const limit = setup.goDownAt ?? toGoal;
	if (limit < toGoal && gainTo(play, result.x!) >= limit) {
		return { end: "tackled" as const, yards: limit };
	}
	if (result.end === "td" || x >= HL) {
		return { end: "touchdown" as const, yards: toGoal };
	}
	if (x <= -HL) {
		return { end: "safety" as const, yards: -setup.yardLine };
	}
	const end: SnapEnd = result.end === "oob" ? "outOfBounds" : "tackled";
	const gain = gainTo(play, result.x!);
	return { end, yards: clamp(gain, 1 - setup.yardLine, toGoal - 1) };
};

const interception = ({ play, result }: Finished) => {
	const end: SnapEnd =
		result.end === "td"
			? "touchdown"
			: result.end === "oob"
				? "outOfBounds"
				: "tackled";
	const back = Math.round((play.intAt! - result.x!) * play.d);
	return {
		end,
		yards: gainTo(play, play.intAt!),
		returnYards: Math.max(0, back),
	};
};

const nearestDefender = ({ state, play }: Finished): Entity => {
	const spot = play.land ?? state.ball;
	const defenders = state.ents.filter((e) => e.team === play.def);
	const away = (e: Entity) => hyp(e.x - spot.x, e.z - spot.z);
	return defenders.reduce((best, e) => (away(e) < away(best) ? e : best));
};

const thrownTo = (finished: Finished, kind: SnapKind) => {
	const { setup, play } = finished;
	if (kind !== "complete" && kind !== "incomplete" && kind !== "interception") {
		return { target: undefined, defender: undefined, airYards: undefined };
	}
	const defender =
		kind === "interception"
			? play.intBy!
			: (play.cover ?? nearestDefender(finished));
	const air = Math.round(play.airYds!);
	const toGoal = FIELD_YARDS - setup.yardLine;
	return {
		target: play.target!.info!.id,
		defender: defender.info!.id,
		airYards: kind === "complete" ? Math.min(air, toGoal) : air,
	};
};

const ballCarried = (finished: Finished, kind: SnapKind) => {
	if (kind === "incomplete" || kind === "throwaway") {
		return { end: "incomplete" as const, yards: 0 };
	}
	return kind === "interception" ? interception(finished) : spotted(finished);
};

const lateralOf = ({ play, result }: Finished, watch: SnapWatch): number => {
	const z = play.thrown ? play.land!.z : (watch.crossedAt() ?? result.z!);
	return (z - play.bz) * play.d;
};

const involved = ({ play, result }: Finished, kind: SnapKind) => ({
	carrier: result.carrier?.info!.id,
	passer: kind === "run" || kind === "scramble" ? undefined : play.qb.info!.id,
	tacklers: result.tackler ? [result.tackler.info!.id] : [],
});

export const toOutcome = (
	finished: Finished,
	watch: SnapWatch,
): SnapOutcome => {
	const kind = kindOf(finished);
	return {
		returnYards: undefined,
		...ballCarried(finished, kind),
		...thrownTo(finished, kind),
		...involved(finished, kind),
		kind,
		lateral: lateralOf(finished, watch),
		defended: finished.play.miss === "brokenUp",
		timeToThrow: finished.play.releasedAt,
		blocks: watch.blocks(),
		frames: finished.state.rec,
	};
};
