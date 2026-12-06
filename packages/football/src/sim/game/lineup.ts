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
import type { OffenseComposites } from "../talentPassOdds.ts";
import type {
	Formation,
	PlayerGameSim,
	PlayersOnField,
	TeamGameSim,
	CompositeRating,
} from "../types.ts";
import type { GameSimHost, LineupPlayType } from "./host.ts";
import type { PlayComposites } from "./PlayState.ts";

export type LineupHost = Pick<
	GameSimHost,
	| "compositeScale"
	| "composites"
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
	sim: Pick<LineupHost, "playersOnField">,
	t: TeamNum,
	pos: Position,
) => {
	const players = sim.playersOnField[t][pos];

	if (!players || !players[0]) {
		throw new Error(`No player found at position ${pos}`);
	}

	return players[0];
};

const offenseComposites = (players: PlayersOnField): OffenseComposites => {
	const [passBlocking, runBlocking] = getBlockingFactors(players);
	return {
		receiving: getCompositeFactor(players, COMPOSITE_FACTOR_OPTIONS.receiving),
		rushing: getCompositeFactor(players, COMPOSITE_FACTOR_OPTIONS.rushing),
		passBlocking,
		runBlocking,
	};
};

const defenseComposites = (
	players: PlayersOnField,
): PlayComposites["defense"] => ({
	passRushing: getCompositeFactor(
		players,
		COMPOSITE_FACTOR_OPTIONS.passRushing,
	),
	runStopping: getCompositeFactor(
		players,
		COMPOSITE_FACTOR_OPTIONS.runStopping,
	),
	passCoverage: getCompositeFactor(
		players,
		COMPOSITE_FACTOR_OPTIONS.passCoverage,
	),
	tackling: getCompositeFactor(players, COMPOSITE_FACTOR_OPTIONS.tackling),
});

const playComposites = (
	offense: PlayersOnField,
	defense: PlayersOnField,
): PlayComposites => ({
	offense: offenseComposites(offense),
	defense: defenseComposites(defense),
});

const FORMATIONS_BY_PLAY: Record<
	Exclude<LineupPlayType, "starters">,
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

const STARTING_FORMATION = formations.normal[0]!;

const formationFor = (sim: LineupHost, playType: LineupPlayType) =>
	playType === "starters"
		? STARTING_FORMATION
		: choiceWith(sim.rng, FORMATIONS_BY_PLAY[playType]);

const isHealthy = (p: PlayerGameSim) => !p.injured;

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
	const rested = (p: PlayerGameSim) =>
		!p.injured && sim.rng() < modifier * fatigue(p.energy, p.injured);
	fillFrom(fill, depth, FATIGUE_POS.has(pos) ? rested : isHealthy);
	fillFrom(fill, depth, isHealthy);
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
	sim.composites = playComposites(
		sim.playersOnField[sim.field.o],
		sim.playersOnField[sim.field.d],
	);
};

// The first healthy players of the depth chart in the starting formation, with no fatigue, no draw and no stat, which makes a team's talent a fact about its roster instead of about who is rested this snap
const startingSide = (team: TeamGameSim, positions: Formation["off"]) => {
	const pidsUsed = new Set<number>();
	const side: PlayersOnField = {};
	for (const pos of keys(positions)) {
		const fill = { players: [], pidsUsed, numPlayers: positions[pos]! };
		fillFrom(fill, team.depth[pos], isHealthy);
		fillFrom(fill, team.depth[pos], () => true);
		side[pos] = fill.players;
	}
	return side;
};

export type StartersTalent = {
	qb: PlayerGameSim | undefined;
	composites: PlayComposites;
};

export const startersTalent = (
	sim: Pick<LineupHost, "field" | "team">,
): StartersTalent => {
	const offense = startingSide(sim.team[sim.field.o], STARTING_FORMATION.off);
	const defense = startingSide(sim.team[sim.field.d], STARTING_FORMATION.def);
	return { qb: offense.QB?.[0], composites: playComposites(offense, defense) };
};

export const pickPlayer = (
	sim: Pick<LineupHost, "playersOnField" | "rng">,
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
