import type { TeamNum } from "../../playByPlay.ts";
import type { PlayerGameSim, PlayersOnField } from "../types.ts";
import type { GameSimHost } from "./host.ts";

export type WearHost = Pick<
	GameSimHost,
	| "baseInjuryRate"
	| "clockState"
	| "lngTracker"
	| "field"
	| "playByPlay"
	| "playersOnField"
	| "recordStat"
	| "rng"
	| "team"
>;

const teamNums: [TeamNum, TeamNum] = [0, 1];

const FEWER_INJURIES_POS = new Set(["QB", "P", "K"]);

// Adds the possession's time to everyone on the field and tires them
const tireOnFieldPlayers = (
	sim: WearHost,
	t: TeamNum,
	players: PlayerGameSim[],
	possessionTime: number,
	onField: Set<unknown>,
) => {
	for (const p of players) {
		onField.add(p.id);
		p.stat.min += possessionTime;
		sim.team[t].stat.min += possessionTime;

		// This used to be 0.04. Increase more to lower PT
		p.energy += -0.08 * (1 - p.compositeRating.endurance);

		if (p.energy < 0) {
			p.energy = 0;
		}
	}
};

const restBenchPlayers = (
	bench: PlayerGameSim[],
	onField: ReadonlySet<unknown>,
) => {
	for (const p of bench) {
		if (!onField.has(p.id)) {
			p.energy += 0.5;

			if (p.energy > 1) {
				p.energy = 1;
			}
		}
	}
};

export const updatePlayingTime = (sim: WearHost, possessionTime: number) => {
	sim.recordStat(sim.field.o, undefined, "timePos", possessionTime);
	const onField = new Set();

	for (const t of teamNums) {
		// Get rid of this after making sure playersOnField is always set, even for special teams
		if (sim.playersOnField[t] === undefined) {
			continue;
		}

		for (const players of Object.values(sim.playersOnField[t])) {
			tireOnFieldPlayers(sim, t, players, possessionTime, onField);
		}

		restBenchPlayers(sim.team[t].player, onField);
	}
};

const rollInjury = (sim: WearHost, t: TeamNum, p: PlayerGameSim) => {
	if (!(sim.rng() < p.injuryRate)) {
		return;
	}
	// 50% as many injuries for some positions
	if (FEWER_INJURIES_POS.has(p.pos) && sim.rng() < 0.5) {
		return;
	}

	p.injured = true;
	p.newInjury = true;
	sim.playByPlay.logEvent({
		type: "injury",
		clock: sim.clockState.clock,
		injuredPID: p.id,
		names: [`${p.pos} ${p.name}`],
		t,
	});
};

const playersOnFieldOf = (byPosition: PlayersOnField) => {
	const onField = new Set<PlayerGameSim>();

	for (const players of Object.values(byPosition)) {
		for (const p of players) {
			onField.add(p);
		}
	}

	return onField;
};

export const injuries = (sim: WearHost) => {
	if (sim.baseInjuryRate === 0) {
		return;
	}

	for (const t of teamNums) {
		// Get rid of this after making sure playersOnField is always set, even for special teams
		if (sim.playersOnField[t] === undefined) {
			continue;
		}

		for (const p of playersOnFieldOf(sim.playersOnField[t])) {
			rollInjury(sim, t, p);
		}
	}
};
