import { mean, clamp } from "@fne/kernel";
import type { PlanPosition } from "../roster/positionPlan.ts";
import type { PlayedGame } from "../season/standings.ts";

const TACKLES = ["defTckSolo", "defTckAst"];
// The stat that counts a player's part of the work of his team. A lineman, a kicker and a punter are counted by the games they started or played.
const SHARE_KEYS: Record<PlanPosition, string[]> = {
	QB: ["pss"],
	RB: ["rus"],
	WR: ["tgt"],
	TE: ["tgt"],
	OL: [],
	DL: TACKLES,
	LB: TACKLES,
	CB: TACKLES,
	S: TACKLES,
	K: [],
	P: [],
};
// A schedule one deviation harder than average is worth this much more production
const SCHEDULE_WEIGHT = 0.08;
const MAX_SCHEDULE_FACTOR = 1.2;
const MIN_SCHEDULE_FACTOR = 0.8;

type Totals = Record<string, number>;

const sumOf = (keys: string[], totals: Totals) =>
	keys.reduce((sum, key) => sum + (totals[key] ?? 0), 0);

export const shareOf = (keys: string[], totals: Totals, team: Totals) => {
	const whole = sumOf(keys, team);
	return whole === 0 ? 0 : sumOf(keys, totals) / whole;
};

const gamesShare = (totals: Totals, key: "gs" | "gp", teamGames: number) =>
	teamGames === 0 ? 0 : Math.min(1, (totals[key] ?? 0) / teamGames);

export const usageShare = (
	pos: PlanPosition,
	totals: Totals,
	team: Totals,
	teamGames: number,
) => {
	const keys = SHARE_KEYS[pos];
	if (keys.length > 0) {
		return shareOf(keys, totals, team);
	}
	return gamesShare(totals, pos === "OL" ? "gs" : "gp", teamGames);
};

// Every stat of a team, summed over its players
export const teamSums = (
	ctidOf: Map<number, number>,
	totals: Map<number, Totals>,
) => {
	const sums = new Map<number, Totals>();
	for (const [pid, mine] of totals) {
		const ctid = ctidOf.get(pid)!;
		const sum = sums.get(ctid) ?? {};
		for (const key in mine) {
			sum[key] = (sum[key] ?? 0) + mine[key]!;
		}
		sums.set(ctid, sum);
	}
	return sums;
};

// The mean rating of the opponents a program played, a rematch counted twice
export const strengthOfSchedule = (
	played: PlayedGame[],
	rating: Map<number, number>,
) => {
	const faced = new Map<number, number[]>();
	const add = (ctid: number, opponent: number) =>
		faced.set(ctid, [...(faced.get(ctid) ?? []), rating.get(opponent)!]);
	for (const game of played) {
		add(game.home, game.away);
		add(game.away, game.home);
	}
	return new Map(
		[...faced].map(([ctid, ratings]) => [ctid, mean(ratings) ?? Number.NaN]),
	);
};

export const scheduleFactor = (sos: number, mean: number, sd: number) => {
	const deviations = sd === 0 ? 0 : (sos - mean) / sd;
	const factor = 1 + SCHEDULE_WEIGHT * deviations;
	return clamp(factor, MIN_SCHEDULE_FACTOR, MAX_SCHEDULE_FACTOR);
};
