import { ONE_SCORE_MARGIN, type WeekRow } from "@fne/football";
import type { Game } from "../../../common/types/game.ts";
import { boxScoreStat } from "../../../common/boxScoreStat.ts";

const EN_DASH = "–";

type Side = Game["teams"][number];

const stat = (side: Side, key: string) => boxScoreStat(side, key) ?? 0;

// A game played before advanced tracking has no valued plays, and leaves a gap instead of a zero
const epaPerPlay = (side: Side) => {
	const plays = stat(side, "drb") + stat(side, "rusPly");
	return plays > 0
		? (stat(side, "drbEpa") + stat(side, "rusEpa")) / plays
		: undefined;
};

// Box score games still record yardage, so a season before tracking charts yards per play instead
const yardsPerPlay = (side: Side) => {
	const plays = stat(side, "pss") + stat(side, "pssSk") + stat(side, "rus");
	return plays > 0
		? (stat(side, "pssYds") - stat(side, "pssSkYds") + stat(side, "rusYds")) /
				plays
		: undefined;
};

export const recordText = (won: number, lost: number, tied: number) =>
	[won, lost, ...(tied > 0 ? [tied] : [])].join(EN_DASH);

// Games decided by 8 points or fewer, as won, lost and, when there are any, tied
export const oneScoreRecord = (scores: { own: number; opp: number }[]) => {
	const close = scores.filter(
		({ own, opp }) => Math.abs(own - opp) <= ONE_SCORE_MARGIN,
	);
	const count = (test: (own: number, opp: number) => boolean) =>
		close.filter(({ own, opp }) => test(own, opp)).length;
	return recordText(
		count((own, opp) => own > opp),
		count((own, opp) => own < opp),
		count((own, opp) => own === opp),
	);
};

// Each team plays once per game day in the regular season, so the order of the days is the order of the weeks
export const weekOfDay = (games: Game[]) => {
	const days = [
		...new Set(games.filter((g) => !g.playoffs).map((g) => g.day ?? 0)),
	].toSorted((a, b) => a - b);
	return new Map(days.map((day, i) => [day, i + 1]));
};

export const resultOf = (own: number, opp: number): WeekRow["result"] => {
	if (own === opp) {
		return "T";
	}
	return own > opp ? "W" : "L";
};

export const sidesOf = (game: Game, tid: number) => {
	const t = game.teams[0].tid === tid ? 0 : 1;
	return { own: game.teams[t], opp: game.teams[t === 0 ? 1 : 0] };
};

export const teamGames = (tid: number, games: Game[]) =>
	games
		.filter(
			(game) => !game.playoffs && game.teams.some((team) => team.tid === tid),
		)
		.toSorted((a, b) => (a.day ?? 0) - (b.day ?? 0) || a.gid - b.gid);

export const weekRows = (
	tid: number,
	games: Game[],
	abbrev: (tid: number) => string,
	tracked: boolean,
): WeekRow[] => {
	const weeks = weekOfDay(games);
	const perPlay = tracked ? epaPerPlay : yardsPerPlay;
	return teamGames(tid, games).map((game) => {
		const { own, opp } = sidesOf(game, tid);
		return {
			gid: game.gid,
			week: weeks.get(game.day ?? 0) ?? 0,
			opponent: abbrev(opp.tid),
			result: resultOf(own.pts, opp.pts),
			score: `${own.pts}${EN_DASH}${opp.pts}`,
			offense: perPlay(own),
			defense: perPlay(opp),
		};
	});
};
