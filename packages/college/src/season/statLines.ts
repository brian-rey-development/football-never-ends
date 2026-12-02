import type { PlayerGameSim, TeamGameSim } from "@fne/football/sim";

// Only the stats that are not zero, under the pro box-score keys
export type StatLine = {
	pid: number;
	ctid: number;
	stats: Record<string, number>;
};

export type GameResult = {
	home: number;
	away: number;
	score: [number, number];
	lines: StatLine[];
	// Players hurt in this game. The season draws what they have and for how long.
	injured: number[];
};

const isCounted = (value: unknown): value is number =>
	typeof value === "number" && value !== 0;

const lineOf = (p: PlayerGameSim, ctid: number): StatLine => ({
	pid: p.id,
	ctid,
	stats: Object.fromEntries(
		Object.entries(p.stat as Record<string, unknown>).filter(
			(entry): entry is [string, number] => isCounted(entry[1]),
		),
	),
});

const linesOf = (t: TeamGameSim) =>
	t.player
		.map((p) => lineOf(p, t.id))
		.filter((line) => Object.keys(line.stats).length > 0);

const hurtIn = (t: TeamGameSim) =>
	t.player.filter((p) => p.newInjury).map((p) => p.id);

export const resultOf = (home: TeamGameSim, away: TeamGameSim): GameResult => ({
	home: home.id,
	away: away.id,
	score: [home.stat.pts, away.stat.pts],
	lines: [...linesOf(home), ...linesOf(away)],
	injured: [...hurtIn(home), ...hurtIn(away)],
});
