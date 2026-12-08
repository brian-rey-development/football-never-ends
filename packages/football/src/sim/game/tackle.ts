import type { PlayerGameSim } from "../types.ts";
import type { Position } from "../../types.ts";
import type { PlayKey } from "../playLocation.ts";
import type { GameSimHost } from "./host.ts";
import { pickPlayer } from "./lineup.ts";

export type TackleHost = Pick<
	GameSimHost,
	| "clockState"
	| "compositeScale"
	| "currentPlay"
	| "field"
	| "id"
	| "playersOnField"
	| "recordStat"
	| "rng"
	| "settings"
	| "team"
>;

// Bias position of tackler based on how far from scrimmage the play is
const getTacklerPositions = (r: number, ydsFromScrimmage: number) => {
	if (ydsFromScrimmage < 2) {
		if (r < 0) {
			return ["DL"] satisfies Position[];
		}
		return r < 0.4 ? (["DL", "LB"] satisfies Position[]) : undefined;
	}
	if (ydsFromScrimmage < 7) {
		if (r < 0.2) {
			return ["LB"] satisfies Position[];
		}
		return r < 0.4 ? (["LB", "S"] satisfies Position[]) : undefined;
	}
	if (ydsFromScrimmage < 15) {
		if (r < 0.3) {
			return ["LB", "S"] satisfies Position[];
		}
		return r < 0.95 ? (["LB", "S", "CB"] satisfies Position[]) : undefined;
	}
	if (r < 0.3) {
		return ["S"] satisfies Position[];
	}
	return r < 0.9
		? (["S", "CB"] satisfies Position[])
		: (["S", "CB", "LB"] satisfies Position[]);
};

// A play can end with nobody to credit, out of bounds or on a slide
export const addTackle = (
	sim: TackleHost,
	tacklers: readonly PlayerGameSim[],
	loss: boolean,
) => {
	if (tacklers.length > 0) {
		sim.currentPlay.addEvent({
			type: "tck",
			tacklers: new Set(tacklers),
			loss,
		});
	}
};

export const doTackle = (
	sim: TackleHost,
	{ ydsFromScrimmage }: { ydsFromScrimmage: number | undefined },
) => {
	const d = sim.currentPlay.state.current.d;

	// For non-sacks, record tackler(s)
	if (sim.rng() < 0.9) {
		let positions: Position[] | undefined;
		if (ydsFromScrimmage !== undefined) {
			positions = getTacklerPositions(sim.rng(), ydsFromScrimmage);
		}

		const tacklers =
			sim.rng() < 0.25
				? new Set([
						pickPlayer(sim, d, "tackling", positions, 1.5),
						pickPlayer(sim, d, "tackling", positions, 1.5),
					])
				: new Set([pickPlayer(sim, d, "tackling", positions, 1.5)]);

		sim.currentPlay.addEvent({
			type: "tck",
			tacklers,
			loss: ydsFromScrimmage !== undefined && ydsFromScrimmage < 0,
		});
	}
};

// The location and lane of a play are drawn from this and not from Math.random, which would shift every seeded result
export const playKey = (sim: TackleHost, yds: number): PlayKey => {
	return {
		gameId: sim.id,
		quarter: sim.team[0].stat.ptsQtrs.length,
		clock: sim.clockState.clock,
		scrimmage: sim.field.scrimmage,
		down: sim.field.down,
		toGo: sim.field.toGo,
		yds,
	};
};
