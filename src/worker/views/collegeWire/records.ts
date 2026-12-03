import type { FactGame } from "../../core/college/index.ts";

export type RecordOf = (ctid: number, week: number) => string | undefined;

const playedBy = (game: FactGame, ctid: number) =>
	game.home === ctid || game.away === ctid;

const wonBy = (game: FactGame, ctid: number) =>
	game.home === ctid
		? game.homePts > game.awayPts
		: game.awayPts > game.homePts;

const UNKNOWN: RecordOf = () => undefined;

// A program's wins and losses through a week, the way a paper prints it next to the score. A season whose weeks were not kept has no games to count, so its records are unknown rather than 0-0
export const recordsOf = (games: readonly FactGame[]): RecordOf =>
	games.length === 0
		? UNKNOWN
		: (ctid, week) => {
				const played = games.filter((g) => g.week <= week && playedBy(g, ctid));
				const won = played.filter((g) => wonBy(g, ctid)).length;
				return `${won}-${played.length - won}`;
			};
