import { coachingOf, familyName, type Coaching } from "../collegeHub/shared.ts";
import { COLLEGE_IDENTITY } from "../../../common/collegeIdentity.ts";
import type { CollegePostGame, CollegeSeason, CollegeTeam } from "@fne/college";
import { SEASON_WEEKS } from "@fne/college";
import { ranksOf } from "../collegePrograms.ts";
import { type ProgramHeader, standingOf } from "./types.ts";

const winnerOf = ({ home, away, score }: CollegePostGame) => {
	if (!score || score[0] === score[1]) {
		return undefined;
	}
	return score[0] > score[1] ? home : away;
};

const wonConferenceTitle = (doc: CollegeSeason, ctid: number) =>
	(doc.postseason?.titleGames ?? []).some((game) => winnerOf(game) === ctid);

const coachRecord = (
	team: CollegeTeam,
	doc: CollegeSeason,
	{ coach, since }: Coaching,
) => {
	const lines = team.history.filter(
		(line) =>
			line.coach === coach && line.season >= since && line.season <= doc.season,
	);
	const counted = team.history.some((line) => line.season === doc.season)
		? { won: 0, lost: 0 }
		: standingOf(doc, team.ctid);
	return {
		coachWon: lines.reduce((sum, line) => sum + line.won, counted.won),
		coachLost: lines.reduce((sum, line) => sum + line.lost, counted.lost),
	};
};

const identityOf = (team: CollegeTeam) => ({
	ctid: team.ctid,
	abbrev: team.abbrev,
	name: team.name,
	nickname: COLLEGE_IDENTITY[team.abbrev]?.nickname ?? "",
	jersey: COLLEGE_IDENTITY[team.abbrev]?.jersey,
	conference: team.conference,
	division: team.division,
});

const seasonOf = (team: CollegeTeam, doc: CollegeSeason) => {
	const record = standingOf(doc, team.ctid);
	const seed = (doc.postseason?.playoff.seeds ?? []).indexOf(team.ctid) + 1;
	return {
		won: record.won,
		lost: record.lost,
		confWon: record.confWon,
		confLost: record.confLost,
		rank: ranksOf(doc).get(team.ctid),
		finalRank: (doc.revealedWeek ?? 0) >= SEASON_WEEKS,
		nationalChampion: doc.postseason?.champion === team.ctid,
		conferenceChampion: wonConferenceTitle(doc, team.ctid),
		seed: seed > 0 ? seed : undefined,
	};
};

const coachOf = (team: CollegeTeam, doc: CollegeSeason) => {
	const coaching = coachingOf(team, doc.season);
	return {
		coach: coaching.coach,
		coachSince: coaching.since,
		...coachRecord(team, doc, coaching),
		scheme: familyName(coaching.family),
	};
};

export const shapeHeader = (
	team: CollegeTeam,
	doc: CollegeSeason,
): ProgramHeader => ({
	...identityOf(team),
	...seasonOf(team, doc),
	...coachOf(team, doc),
});
