import helpers from "../../../util/helpers.ts";
import { getPlayInWinnerLoser } from "../../season/playoffBracket.ts";
import type { PlayInTournament } from "../../../../common/types/playoffs.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import { isPlayed } from "./playIn.ts";
import type {
	Bracket,
	Matchup,
	PlayoffsOddsSets,
	TeamOdds,
	TeamOddsTeam,
} from "./types.ts";

// Clinched at least a spot in the playoffs proper, not just the play-in
const CLINCHED_PLAYOFFS = new Set<TeamSeason["clinchedPlayoffs"]>([
	"x",
	"y",
	"z",
]);

// Everyone in these matchups, including teams with a bye
export const getFirstRoundTids = (matchups: Matchup[]) => {
	const tids = new Set<number>();
	for (const { home, away } of matchups) {
		tids.add(home.tid);
		if (away) {
			tids.add(away.tid);
		}
	}
	return tids;
};

export const getChampion = (bracket: Bracket, season: number) => {
	const lastRound = bracket.series.length - 1;
	const finals = bracket.series[lastRound]?.[0];
	if (!finals?.away) {
		return;
	}

	const numGamesToWin = helpers.numGamesToWinRound(lastRound, season);
	if (finals.home.won >= numGamesToWin) {
		return finals.home.tid;
	}
	if (finals.away.won >= numGamesToWin) {
		return finals.away.tid;
	}
};

const addPlayInTeams = (alive: Set<number>, playIn: PlayInTournament) => {
	for (const { home, away } of playIn) {
		alive.add(home.tid);
		alive.add(away.tid);
	}
	// Losing the game between the bottom 2 teams or the last game is elimination
	for (const game of [playIn[1], playIn[2]]) {
		if (game && isPlayed(game)) {
			alive.delete(getPlayInWinnerLoser(game).loser.tid);
		}
	}
};

const getAliveTidsBeforeRounds = (bracket: Bracket) => {
	const alive = new Set<number>();
	for (const { home, away } of bracket.series[0]!) {
		for (const t of [home, away]) {
			if (t && !t.pendingPlayIn) {
				alive.add(t.tid);
			}
		}
	}

	for (const playIn of bracket.playIns ?? []) {
		addPlayInTeams(alive, playIn);
	}
	return alive;
};

// Teams that can still win the title
export const getAliveTids = (bracket: Bracket, season: number) => {
	if (bracket.currentRound === -1) {
		return getAliveTidsBeforeRounds(bracket);
	}

	const alive = new Set<number>();
	const numGamesToWin = helpers.numGamesToWinRound(
		bracket.currentRound,
		season,
	);
	for (const { home, away } of bracket.series[bracket.currentRound]!) {
		if (!away || away.won < numGamesToWin) {
			alive.add(home.tid);
		}
		if (away && home.won < numGamesToWin) {
			alive.add(away.tid);
		}
	}
	return alive;
};

const getBracketOddsSets = (
	playoffSeries: Bracket,
	season: number,
): PlayoffsOddsSets => {
	const clinchedTids = getFirstRoundTids(
		playoffSeries.series[0]!.map(({ home, away }) => ({
			home,
			away: away?.pendingPlayIn ? undefined : away,
		})),
	);
	const aliveTids = getAliveTids(playoffSeries, season);
	return {
		clinchedTids,
		playoffsAliveTids: new Set([...clinchedTids, ...aliveTids]),
	};
};

export const getPlayoffsOddsSets = (
	playoffSeries: Bracket | undefined,
	teams: TeamOddsTeam[],
	season: number,
): PlayoffsOddsSets => {
	if (playoffSeries) {
		return getBracketOddsSets(playoffSeries, season);
	}

	const tidsWhere = (isIncluded: (t: TeamOddsTeam) => boolean) =>
		new Set(teams.filter(isIncluded).map((t) => t.teamSeason.tid));
	return {
		clinchedTids: tidsWhere((t) => CLINCHED_PLAYOFFS.has(t.clinchedPlayoffs)),
		playoffsAliveTids: tidsWhere((t) => t.clinchedPlayoffs !== "o"),
	};
};

export const getPlayoffsOdds = (
	{ clinchedTids, playoffsAliveTids }: PlayoffsOddsSets,
	tid: number,
	count: number,
	numCounted: number,
) => {
	if (clinchedTids.has(tid)) {
		return { prob: 1, resolved: true };
	}
	if (!playoffsAliveTids.has(tid)) {
		return { prob: 0, resolved: true };
	}
	return { prob: count / Math.max(numCounted, 1) };
};

export const getChampionOdds = (
	teams: TeamOddsTeam[],
	oddsSets: PlayoffsOddsSets,
	champion: number,
) => {
	const odds: TeamOdds = {};
	for (const { teamSeason } of teams) {
		const { tid } = teamSeason;
		odds[tid] = {
			playoffs: getPlayoffsOdds(oddsSets, tid, 0, 0),
			title: { prob: tid === champion ? 1 : 0, resolved: true },
		};
	}
	return odds;
};
