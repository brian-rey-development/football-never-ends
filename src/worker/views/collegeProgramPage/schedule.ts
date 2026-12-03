import { sentenceLabel } from "../collegeHub/shared.ts";
import type { CollegeSeason, CollegeTeam } from "@fne/college";
import { type ScheduledGame } from "@fne/college";
import type { FactGame, SeasonFacts } from "../../core/college/index.ts";
import {
	type Opponent,
	type PlayedRow,
	type UpcomingRow,
	type ScheduleData,
} from "./types.ts";
import { gamesOf, whereOf, sidesOf } from "./margins.ts";

const kindOf = (label: string | undefined, conference: boolean) => {
	if (label) {
		return sentenceLabel(label);
	}
	return conference ? "Conference" : "Non-conference";
};

const opponentOf = (teams: readonly CollegeTeam[], ctid: number): Opponent => {
	const found = teams.find((t) => t.ctid === ctid);
	return { ctid, abbrev: found?.abbrev ?? "", name: found?.name ?? "" };
};

const rankBefore = (doc: CollegeSeason, week: number, ctid: number) => {
	const ranking = doc.rankings?.find((r) => r.week === week - 1);
	const index = ranking?.teams.findIndex((t) => t.ctid === ctid) ?? -1;
	return index >= 0 ? index + 1 : undefined;
};

const playedRow = (
	game: FactGame,
	team: CollegeTeam,
	teams: readonly CollegeTeam[],
	doc: CollegeSeason,
	after: { won: number; lost: number },
): PlayedRow => {
	const { pts, oppPts, opponent } = sidesOf(game, team.ctid);
	const won = pts > oppPts;
	after[won ? "won" : "lost"] += 1;
	return {
		week: game.week,
		where: whereOf(game, team.ctid),
		opponent: {
			...opponentOf(teams, opponent),
			rank: rankBefore(doc, game.week, opponent),
		},
		won,
		pts,
		oppPts,
		after: { ...after },
		kind: kindOf(game.label, game.conference),
	};
};

const playedRows = (
	team: CollegeTeam,
	teams: readonly CollegeTeam[],
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
): PlayedRow[] => {
	const after = { won: 0, lost: 0 };
	return gamesOf(team, facts).map((game) =>
		playedRow(game, team, teams, doc, after),
	);
};

const upcomingRows = (
	team: CollegeTeam,
	teams: readonly CollegeTeam[],
	playedThrough: number,
	scheduled: readonly ScheduledGame[],
): UpcomingRow[] =>
	scheduled
		.filter(
			(game) =>
				game.week > playedThrough &&
				(game.home === team.ctid || game.away === team.ctid),
		)
		.sort((a, b) => a.week - b.week)
		.map((game) => ({
			week: game.week,
			where: whereOf(game, team.ctid),
			opponent: opponentOf(
				teams,
				game.home === team.ctid ? game.away : game.home,
			),
			kind: kindOf(game.label, game.conference),
		}));

export const shapeSchedule = (
	team: CollegeTeam,
	teams: readonly CollegeTeam[],
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
	scheduled: readonly ScheduledGame[],
): ScheduleData => ({
	games: playedRows(team, teams, doc, facts),
	upcoming: upcomingRows(
		team,
		teams,
		Math.max(facts?.week ?? 0, doc.revealedWeek ?? 0),
		scheduled,
	),
});
