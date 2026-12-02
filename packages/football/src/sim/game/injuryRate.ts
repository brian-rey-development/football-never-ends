import type { TeamGameSim } from "../types.ts";

const BASE_AGE = 26;
const MAX_AGE = 50;
const PER_YEAR = 1.03;
const PLAYING_THROUGH_FACTOR = 1.5;

// 3% more or less per year from 26, and half again for a player playing through an injury
const getInjuryRate = (
	baseRate: number,
	age: number,
	playingThroughInjury?: boolean,
) => {
	const injuryRate = baseRate * PER_YEAR ** (Math.min(MAX_AGE, age) - BASE_AGE);
	return playingThroughInjury
		? injuryRate * PLAYING_THROUGH_FACTOR
		: injuryRate;
};

// Age and playing through an injury do not change during a game, so the rates are set once, with the training camp factor of the team applied
export const initInjuryRates = (
	teams: readonly TeamGameSim[],
	baseRate: number,
) => {
	for (const t of teams) {
		for (const p of t.player) {
			p.injuryRate = getInjuryRate(
				baseRate,
				p.age,
				p.injury.gamesRemaining > 0,
			);
		}
	}
	for (const t of teams) {
		if (t.injuryFactor === undefined) {
			continue;
		}
		for (const p of t.player) {
			p.injuryRate *= t.injuryFactor;
		}
	}
};
