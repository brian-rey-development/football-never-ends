import type { PlayoffSeries, PlayoffSeriesTeam } from "./types/playoffs.ts";

export type RoundState = "won" | "bye" | "playing" | "lost" | "ahead";

type PostseasonOpponent = { tid: number; seed: number };

export type PostseasonPath = {
	rounds: { name: string; state: RoundState }[];
	seed: number;
	opponent?: PostseasonOpponent;
};

type Matchup = PlayoffSeries["series"][number][number];

const sideOf = (matchup: Matchup, tid: number) => {
	if (matchup.home.tid === tid) {
		return { user: matchup.home, opp: matchup.away };
	}
	return matchup.away?.tid === tid
		? { user: matchup.away, opp: matchup.home }
		: undefined;
};

const stateOf = (
	user: PlayoffSeriesTeam,
	opp: PlayoffSeriesTeam | undefined,
	toWin: number,
): RoundState => {
	if (!opp) {
		return "bye";
	}
	if (user.won >= toWin) {
		return "won";
	}
	return opp.won >= toWin ? "lost" : "playing";
};

// Each round of the bracket from the user's side: won, a bye, the round being played, the round they went out in, or still ahead. Undefined when the team is not in the bracket
export const postseasonPath = (
	series: PlayoffSeries["series"],
	tid: number,
	{
		names,
		toWin,
	}: { names: readonly string[]; toWin: (round: number) => number },
): PostseasonPath | undefined => {
	const sides = names.map((_, round) =>
		(series[round] ?? []).map((m) => sideOf(m, tid)).find(Boolean),
	);
	const first = sides[0];
	if (!first) {
		return undefined;
	}
	const states = sides.map((side, round) =>
		side ? stateOf(side.user, side.opp, toWin(round)) : "ahead",
	);
	const playing = sides[states.indexOf("playing")]?.opp;
	return {
		rounds: names.map((name, round) => ({ name, state: states[round]! })),
		seed: first.user.seed,
		opponent: playing ? { tid: playing.tid, seed: playing.seed } : undefined,
	};
};
