import type { CollegeTeam } from "@fne/college";
import type { FactGame, SeasonFacts } from "../../core/college/index.ts";
import { type Where, type MarginBar } from "./types.ts";

export const gamesOf = (team: CollegeTeam, facts: SeasonFacts | undefined) =>
	(facts?.games ?? []).filter(
		(game) => game.home === team.ctid || game.away === team.ctid,
	);

export const whereOf = (
	game: { home: number; neutral?: boolean },
	ctid: number,
): Where => {
	if (game.neutral) {
		return "neutral";
	}
	return game.home === ctid ? "vs" : "at";
};

export const sidesOf = (game: FactGame, ctid: number) =>
	game.home === ctid
		? { pts: game.homePts, oppPts: game.awayPts, opponent: game.away }
		: { pts: game.awayPts, oppPts: game.homePts, opponent: game.home };

const abbrevOf = (teams: readonly CollegeTeam[], ctid: number) =>
	teams.find((t) => t.ctid === ctid)?.abbrev ?? "";

export const shapeMargins = (
	team: CollegeTeam,
	teams: readonly CollegeTeam[],
	facts: SeasonFacts | undefined,
): MarginBar[] =>
	gamesOf(team, facts).map((game) => {
		const { pts, oppPts, opponent } = sidesOf(game, team.ctid);
		return {
			week: game.week,
			opponent: abbrevOf(teams, opponent),
			margin: pts - oppPts,
			won: pts > oppPts,
			where: whereOf(game, team.ctid),
			pts,
			oppPts,
		};
	});
