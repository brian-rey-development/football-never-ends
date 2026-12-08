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

// The tackle spot includes the forward fall, so scores are judged where the carrier was at contact
const spotted = ({ setup, play, result }: Finished) => {
	const contact = result.carrier!.x * play.d;
	const toGoal = FIELD_YARDS - setup.yardLine;
	if (contact >= HL) {
		return { end: "touchdown" as const, yards: toGoal };
	}
	if (contact <= -HL) {
		return { end: "safety" as const, yards: -setup.yardLine };
	}
	const end: SnapEnd = result.end === "oob" ? "outOfBounds" : "tackled";
	const reached = gainTo(play, result.carrier!.x);
	const limit = Math.max(setup.goDownAt ?? toGoal, reached);
	const gain = Math.min(gainTo(play, result.x!), limit);
	return { end, yards: clamp(gain, 1 - setup.yardLine, toGoal - 1) };
};

const returnEnd = ({ play, result }: Finished): SnapEnd => {
	if (result.end === "td") {
		return "touchdown";
	}
	if (result.carrier!.x * play.d >= HL) {
		return "touchback";
	}
	return result.end === "oob" ? "outOfBounds" : "tackled";
};

// Neither number is clipped to the field, a pick in the end zone needs both to place the touchback
const interception = (finished: Finished) => {
	const { play, result } = finished;
	return {
		end: returnEnd(finished),
		yards: gainTo(play, play.intAt!),
		returnYards: Math.round((play.intAt! - result.x!) * play.d),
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
): Omit<SnapOutcome, "aftermath"> => {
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
