import { clamp, choiceWith, keys } from "@fne/kernel";
import { FATIGUE_POS, POSITIONS } from "../../constants.ts";
import type { TeamNum } from "../../playByPlay.ts";
import type { Position } from "../../types.ts";
import { formations } from "../formations.ts";
import {
	type CompositeFactorParams,
	getCompositeFactor,
	getBlockingFactors,
} from "../getCompositeFactor.ts";
import { getPlayers } from "../getPlayers.ts";
import type { Formation, PlayerGameSim, CompositeRating } from "../types.ts";
import type { GameSimHost, LineupPlayType } from "./host.ts";

export type LineupHost = Pick<
	GameSimHost,
	| "compositeScale"
	| "field"
	| "playersOnField"
	| "recordStat"
	| "rng"
	| "settings"
	| "team"
>;

const COMPOSITE_FACTOR_OPTIONS = {
	receiving: {
		positions: ["WR", "TE", "RB"],
		orderFunc: (p) => p.ovrs.WR,
		weightsMain: [5, 3, 2],
		weightsBonus: [0.5, 0.25],
		valFunc: (p) => p.ovrs.WR / 100,
	},
	rushing: {
		positions: ["RB", "WR", "QB"],
		orderFunc: (p) => p.ovrs.RB,
		weightsMain: [1],
		weightsBonus: [0.1],
		valFunc: (p) => (p.ovrs.RB / 100 + p.compositeRating.rushing) / 2,
	},
	passRushing: {
		positions: ["DL", "LB"],
		orderFunc: (p) => p.ovrs.DL,
		weightsMain: [5, 4, 3, 2, 1],
		weightsBonus: [],
		valFunc: (p) => (p.ovrs.DL / 100 + p.compositeRating.passRushing) / 2,
	},
	runStopping: {
		positions: ["DL", "LB", "S"],
		orderFunc: (p) => p.ovrs.DL,
		weightsMain: [5, 4, 3, 2, 2, 1, 1],
		weightsBonus: [0.5, 0.5],
		valFunc: (p) => (p.ovrs.DL / 100 + p.compositeRating.runStopping) / 2,
	},
	passCoverage: {
		positions: ["CB", "S", "LB"],
		orderFunc: (p) => p.ovrs.CB,
		weightsMain: [5, 4, 3, 2, 1, 1],
		weightsBonus: [0.5, 0.5],
		valFunc: (p) => (p.ovrs.CB / 100 + p.compositeRating.passCoverage) / 2,
	},
	tackling: {
		positions: ["DL", "LB", "S"],
		orderFunc: (p) => p.ovrs.LB,
		weightsMain: [5, 4, 3, 2, 1],
		weightsBonus: [],
		valFunc: (p) => (p.ovrs.LB / 100 + p.compositeRating.tackling) / 2,
	},
} satisfies Record<string, CompositeFactorParams>;

/**
 * Convert energy into fatigue, which can be multiplied by a rating to get a fatigue-adjusted value.
 *
 * @param {number} energy A player's energy level, from 0 to 1 (0 = lots of energy, 1 = none).
 * @return {number} Fatigue, from 0 to 1 (0 = lots of fatigue, 1 = none).
 */
const fatigue = (energy: number, injured: boolean): number => {
	if (injured) {
		return 0;
	}

	energy += 0.05;

	if (energy > 1) {
		energy = 1;
	}

	return energy;
};

export const homeCourtAdvantage = (
	sim: LineupHost,
	homeCourtFactor: number,
) => {
	const homeCourtModifier =
		homeCourtFactor *
		clamp(1 + sim.settings.homeCourtAdvantage / 100, 0.01, Infinity);

	for (const t of [0, 1] as const) {
		let factor;

		if (t === 0) {
			factor = homeCourtModifier; // Bonus for home team
		} else {
			factor = 1.0 / homeCourtModifier; // Penalty for away team
		}
		sim.compositeScale[t] = factor;

		for (const p of sim.team[t].player) {
			for (const r of keys(p.compositeRating)) {
				if (r !== "endurance") {
					p.compositeRating[r] *= factor;
				}
			}
		}
	}
};

export const getTopPlayerOnField = (
	sim: LineupHost,
	t: TeamNum,
	pos: Position,
) => {
	const players = sim.playersOnField[t][pos];

	if (!players || !players[0]) {
		throw new Error(`No player found at position ${pos}`);
	}

	return players[0];
};

const updateTeamCompositeRatings = (sim: LineupHost) => {
	sim.team[sim.field.o].compositeRating.receiving = getCompositeFactor(
		sim.playersOnField[sim.field.o],
		COMPOSITE_FACTOR_OPTIONS.receiving,
	);
	sim.team[sim.field.o].compositeRating.rushing = getCompositeFactor(
		sim.playersOnField[sim.field.o],
		COMPOSITE_FACTOR_OPTIONS.rushing,
	);
	sim.team[sim.field.d].compositeRating.passRushing = getCompositeFactor(
		sim.playersOnField[sim.field.d],
		COMPOSITE_FACTOR_OPTIONS.passRushing,
	);
	sim.team[sim.field.d].compositeRating.runStopping = getCompositeFactor(
		sim.playersOnField[sim.field.d],
		COMPOSITE_FACTOR_OPTIONS.runStopping,
	);
	sim.team[sim.field.d].compositeRating.passCoverage = getCompositeFactor(
		sim.playersOnField[sim.field.d],
		COMPOSITE_FACTOR_OPTIONS.passCoverage,
	);
	sim.team[sim.field.d].compositeRating.tackling = getCompositeFactor(
		sim.playersOnField[sim.field.d],
		COMPOSITE_FACTOR_OPTIONS.tackling,
	);

	const [passBlocking, runBlocking] = getBlockingFactors(
		sim.playersOnField[sim.field.o],
	);
	sim.team[sim.field.o].compositeRating.passBlocking = passBlocking;
	sim.team[sim.field.o].compositeRating.runBlocking = runBlocking;
	/*globalThis.valuesPass ??= [];
	globalThis.valuesPass.push(sim.team[sim.field.o].compositeRating.passBlocking / sim.team[sim.field.d].compositeRating.passRushing)
	globalThis.valuesRun ??= [];
	globalThis.valuesRun.push(sim.team[sim.field.o].compositeRating.runBlocking / sim.team[sim.field.d].compositeRating.runStopping)*/
};

const FORMATIONS_BY_PLAY: Record<
	Exclude<LineupPlayType, "starters" | "startersFake">,
	Formation[]
> = {
	run: formations.normal,
	pass: formations.normal,
	extraPoint: formations.fieldGoal,
	fieldGoal: formations.fieldGoal,
	punt: formations.punt,
	kickoff: formations.kickoff,
};

// Without it basically only the top 3 WR play, maybe because formations with fewer than 3 WR rest some of them, so 3 WR sets would have to be called very often to ever tire them all
const WR_FATIGUE_MODIFIER = 0.75;

type Fill = {
	players: PlayerGameSim[];
	pidsUsed: Set<number>;
	numPlayers: number;
};

const formationFor = (sim: LineupHost, playType: LineupPlayType) =>
	playType === "starters" || playType === "startersFake"
		? formations.normal[0]!
		: choiceWith(sim.rng, FORMATIONS_BY_PLAY[playType]);

// Walks the depth chart in order, so accept is only asked about players still needed and not already used
const fillFrom = (
	fill: Fill,
	depth: readonly PlayerGameSim[],
	accept: (p: PlayerGameSim) => boolean,
) => {
	for (const p of depth) {
		if (fill.players.length >= fill.numPlayers) {
			break;
		}
		if (!fill.pidsUsed.has(p.id) && accept(p)) {
			fill.players.push(p);
			fill.pidsUsed.add(p.id);
		}
	}
};

// Rested players first, then tired ones, then injured ones if the depth chart runs out
const playersAt = (sim: LineupHost, t: TeamNum, pos: Position, fill: Fill) => {
	const depth = sim.team[t].depth[pos];
	const modifier = pos === "WR" ? WR_FATIGUE_MODIFIER : 1;
	const healthy = (p: PlayerGameSim) => !p.injured;
	const rested = (p: PlayerGameSim) =>
		!p.injured && sim.rng() < modifier * fatigue(p.energy, p.injured);
	fillFrom(fill, depth, FATIGUE_POS.has(pos) ? rested : healthy);
	fillFrom(fill, depth, healthy);
	fillFrom(fill, depth, () => true);
	return fill.players;
};

const recordAppearances = (
	sim: LineupHost,
	t: TeamNum,
	players: readonly PlayerGameSim[],
	playType: LineupPlayType,
) => {
	for (const p of players) {
		if (playType === "starters") {
			sim.recordStat(t, p, "gs");
		}
		sim.recordStat(t, p, "gp");
		sim.recordStat(t, p, "advGp");
	}
};

// No player is used at two positions
const lineUpSide = (
	sim: LineupHost,
	t: TeamNum,
	positions: Formation["off"],
	playType: LineupPlayType,
) => {
	const pidsUsed = new Set<number>();
	sim.playersOnField[t] = {};
	for (const pos of keys(positions)) {
		const fill = { players: [], pidsUsed, numPlayers: positions[pos]! };
		const players = playersAt(sim, t, pos, fill);
		sim.playersOnField[t][pos] = players;
		recordAppearances(sim, t, players, playType);
	}
};

export const updatePlayersOnField = (
	sim: LineupHost,
	playType: LineupPlayType,
) => {
	const formation = formationFor(sim, playType);
	lineUpSide(sim, sim.field.o, formation.off, playType);
	lineUpSide(sim, sim.field.d, formation.def, playType);
	updateTeamCompositeRatings(sim);
};

export const pickPlayer = (
	sim: LineupHost,
	t: TeamNum,
	rating?: CompositeRating,
	positions: Position[] = POSITIONS,
	power: number = 1,
) => {
	const players = getPlayers(sim.playersOnField[t], positions);
	const weightFunc =
		rating !== undefined
			? (p: PlayerGameSim) =>
					(p.compositeRating[rating] * fatigue(p.energy, p.injured)) ** power
			: undefined;
	return choiceWith(sim.rng, players, weightFunc);
};
