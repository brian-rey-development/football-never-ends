import g from "../../../util/g.ts";
import {
	getPlayInFinalGame,
	getPlayInTargetTid,
	getPlayInWinnerLoser,
	placePlayInWinner,
} from "../../season/playoffBracket.ts";
import type { PlayInTournament } from "../../../../common/types/playoffs.ts";
import type { Bracket, Matchup, PlayInGame, SimInfo } from "./types.ts";

export const isPlayed = (game: PlayInGame | undefined) =>
	game !== undefined && game.home.won + game.away.won > 0;

// The first 2 games of each play-in are on the first day, and the last game is on the next day
export const getNumPlayInDaysLeft = (bracket: Bracket) => {
	if (bracket.currentRound !== -1 || !bracket.playIns) {
		return 0;
	}
	if (
		bracket.playIns.some(
			(playIn) => !isPlayed(playIn[0]) || !isPlayed(playIn[1]),
		)
	) {
		return 2;
	}
	if (bracket.playIns.some((playIn) => !isPlayed(playIn[2]))) {
		return 1;
	}
	return 0;
};

// Returns a copy of the game with the winner decided, if it was not already played
const playPlayInGame = (game: PlayInGame, day: number, info: SimInfo) => {
	if (isPlayed(game)) {
		return game;
	}
	const neutral = g.get("neutralSite") === "playoffs";
	const { tid: homeTid } = game.home;
	const gameDay = info.numDaysUntilPlayoffs + day;
	const homeWins =
		info.random() < info.getGameProb(homeTid, game.away.tid, neutral, gameDay);
	return homeWins
		? { ...game, home: { ...game.home, won: 1 } }
		: { ...game, away: { ...game.away, won: 1 } };
};

const simPlayIn = (
	playIn: PlayInTournament,
	numDaysLeft: number,
	info: SimInfo,
) => {
	const played: PlayInTournament = [
		playPlayInGame(playIn[0], 0, info),
		playPlayInGame(playIn[1], 0, info),
	];
	const finalGame = playIn[2] ?? getPlayInFinalGame(played);
	played.push(playPlayInGame(finalGame, numDaysLeft - 1, info));
	return played;
};

const placePlayInWinners = (
	firstRound: Matchup[],
	played: PlayInTournament,
) => {
	for (const [gameIndex, game] of played.entries()) {
		const targetTid = getPlayInTargetTid(played, gameIndex);
		if (targetTid !== undefined) {
			const { winner } = getPlayInWinnerLoser(game);
			placePlayInWinner(firstRound, targetTid, winner);
		}
	}
};

export const simPlayIns = (bracket: Bracket, info: SimInfo) => {
	const numDaysLeft = getNumPlayInDaysLeft(bracket);
	const firstRound = bracket.series[0]!.map((matchup) => ({ ...matchup }));
	for (const playIn of bracket.playIns ?? []) {
		placePlayInWinners(firstRound, simPlayIn(playIn, numDaysLeft, info));
	}
	return firstRound;
};
