import type { CollegeRanking, CollegeSeason } from "@fne/college";
import type { FactGame, SeasonFacts } from "../../core/college/index.ts";
import { lookup, programOf, type ByCtid, type Teams } from "./shared.ts";
import { shapeTop25 } from "./standings.ts";
import type { LastGame, Movement, RankingsBody } from "./types.ts";

const RATING_DECIMALS = 10;

const roundRating = (rating: number) =>
	Math.round(rating * RATING_DECIMALS) / RATING_DECIMALS;

const placeOf = (ranking: CollegeRanking | undefined, ctid: number) =>
	ranking?.teams.findIndex((t) => t.ctid === ctid) ?? -1;

const movementOf = (
	previous: CollegeRanking | undefined,
	ctid: number,
	rank: number,
): Movement => {
	if (!previous) {
		return { kind: "same" };
	}
	const before = placeOf(previous, ctid) + 1;
	if (before === 0) {
		return { kind: "new" };
	}
	if (before === rank) {
		return { kind: "same" };
	}
	return before > rank
		? { kind: "up", places: before - rank }
		: { kind: "down", places: rank - before };
};

const lastGameOf = (byCtid: ByCtid, game: FactGame, ctid: number): LastGame => {
	const home = game.home === ctid;
	return {
		won: home ? game.homePts > game.awayPts : game.awayPts > game.homePts,
		pts: home ? game.homePts : game.awayPts,
		oppPts: home ? game.awayPts : game.homePts,
		opponent: programOf(byCtid, home ? game.away : game.home).abbrev,
	};
};

const latestGames = (facts: SeasonFacts | undefined) => {
	const latest = new Map<number, FactGame>();
	for (const game of facts?.games ?? []) {
		latest.set(game.home, game);
		latest.set(game.away, game);
	}
	return latest;
};

export const shapeRankings = (
	teams: Teams,
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
): RankingsBody => {
	const byCtid = lookup(teams);
	const latest = latestGames(facts);
	const [previous, current] = [doc.rankings?.at(-2), doc.rankings?.at(-1)];
	const week = current?.week ?? 0;
	const rows = shapeTop25(teams, doc).map((row, i) => {
		const game = latest.get(row.ctid);
		return {
			...row,
			...(week > 0 ? { rating: roundRating(current!.teams[i]!.rating) } : {}),
			move: movementOf(previous, row.ctid, row.rank),
			...(game ? { last: lastGameOf(byCtid, game, row.ctid) } : {}),
		};
	});
	const dropped = (previous?.teams ?? [])
		.filter((t) => placeOf(current, t.ctid) < 0)
		.map((t) => programOf(byCtid, t.ctid));
	return { tab: "rankings", week, rows, dropped };
};
