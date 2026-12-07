import { clamp } from "@fne/kernel";
import formatScoreWithShootout from "../../../common/formatScoreWithShootout.ts";
import getWinner from "../../../common/getWinner.ts";
import type { Game } from "../../../common/types/game.ts";
import type { View } from "@fne/contract";
import type { PlayByPlayEventScore } from "@fne/football";
import { helpers } from "../../util/helpers.ts";
import type { MatchBoxScore, MatchTeam } from "../LiveGame/MatchCenter.tsx";

export type LogView = View<"gameLog">;
type GamesList = LogView["gamesList"];

export type SavedGame = Omit<MatchBoxScore, "teams"> & {
	gid: number;
	teams: [MatchTeam, MatchTeam];
	scoringSummary: PlayByPlayEventScore[];
	overtime: string;
};

type Result = "W" | "L" | "T";

export type LogRow = {
	gid: number;
	no: number;
	opponent: string;
	away: boolean;
	result: Result;
	score: string;
	forced: boolean;
};

// The worker answers a missing or deleted game with only gid -1, a real one always carries both teams and its scoring
const isSavedGame = (box: object): box is SavedGame =>
	"teams" in box && "scoringSummary" in box;

export const savedGame = (view: LogView) =>
	isSavedGame(view.boxScore) ? view.boxScore : undefined;

const resultOf = (game: Game, side: 0 | 1): Result => {
	const winner = getWinner(game.teams);
	return winner === side ? "W" : winner === undefined || winner < 0 ? "T" : "L";
};

// no counts the games of the list from the first one played, so the newest-first list can be read in either order
export const logRow = (game: Game, list: GamesList, no: number): LogRow => {
	const side = game.teams[0].tid === list.tid ? 0 : 1;
	const other = side === 0 ? 1 : 0;
	const overtime = helpers.overtimeText(game.overtimes, game.numPeriods);
	return {
		gid: game.gid,
		no,
		opponent: list.abbrevs[game.teams[other].tid] ?? "",
		away: side === 1 && !game.neutralSite,
		result: resultOf(game, side),
		score: [
			formatScoreWithShootout(game.teams[side], game.teams[other]),
			overtime,
		]
			.filter(Boolean)
			.join(" "),
		forced: game.forceWin !== undefined,
	};
};

export const quarterText = (quarter: string) =>
	quarter === "OT1" ? "OT" : quarter;

// Box scores from older seasons are deleted by default, so an empty past season gets an explanation
export const boxScoresDeleted = (
	view: Pick<LogView, "season" | "gamesList">,
	currentSeason: number,
) => view.season < currentSeason && view.gamesList.games.length === 0;

const SECONDS_PER_MINUTE = 60;
const DIGITS = /\d+/;

export type ScoringEntry = {
	quarter: string;
	time: string;
	score: [number, number];
	noPoints: boolean;
};

export type FlowPoint = {
	seconds: number;
	score: [number, number];
	quarter?: string;
	time?: string;
};

export type ScoreFlow = {
	periods: number;
	periodSeconds: number;
	points: FlowPoint[];
};

const periodIndex = (quarter: string, numPeriods: number) => {
	const number = Number(DIGITS.exec(quarter)?.[0] ?? 1);
	return quarter.startsWith("OT") ? numPeriods + number - 1 : number - 1;
};

const secondsLeft = (time: string) => {
	const [minutes = 0, seconds = 0] = time.split(":").map(Number);
	const left = minutes * SECONDS_PER_MINUTE + seconds;
	return Number.isFinite(left) ? left : 0;
};

const elapsedAt = (
	entry: ScoringEntry,
	numPeriods: number,
	periodSeconds: number,
) => {
	const played = periodSeconds - secondsLeft(entry.time);
	return (
		periodIndex(entry.quarter, numPeriods) * periodSeconds +
		clamp(played, 0, periodSeconds)
	);
};

// The running score against game time, from kickoff at 0-0 to the final whistle, so each score draws as one step
export const scoreFlow = (
	entries: readonly ScoringEntry[],
	numPeriods: number,
	quarterLength: number,
): ScoreFlow => {
	const periodSeconds = quarterLength * SECONDS_PER_MINUTE;
	const scores = entries
		.filter((entry) => !entry.noPoints)
		.map((entry) => ({
			seconds: elapsedAt(entry, numPeriods, periodSeconds),
			score: entry.score,
			quarter: quarterText(entry.quarter),
			time: entry.time,
		}));
	const periods = Math.max(
		numPeriods,
		...entries.map((entry) => periodIndex(entry.quarter, numPeriods) + 1),
	);
	const final = scores.at(-1)?.score ?? [0, 0];
	return {
		periods,
		periodSeconds,
		points: [
			{ seconds: 0, score: [0, 0] },
			...scores,
			{ seconds: periods * periodSeconds, score: final },
		],
	};
};

export type SavedTotals = {
	yards: number;
	passYards: number;
	rushYards: number;
	yardsPerPlay: number | undefined;
	turnovers: number;
	sacksAllowed: number;
	penalties: number;
	penaltyYards: number;
	possessionSeconds: number | undefined;
};

type StatSource = { players: readonly object[] };

const numberAt = (source: object, key: string) => {
	const value = (source as Record<string, unknown>)[key];
	return typeof value === "number" ? value : undefined;
};

// A saved game keeps team totals, and a game saved without them still has every player's line to add up
const total = (team: StatSource, key: string) =>
	numberAt(team, key) ??
	team.players.reduce((sum, p) => sum + (numberAt(p, key) ?? 0), 0);

export const savedTotals = (team: StatSource): SavedTotals => {
	const [passYards, rushYards] = [total(team, "pssYds"), total(team, "rusYds")];
	const plays = total(team, "pss") + total(team, "rus") + total(team, "pssSk");
	const possession = numberAt(team, "timePos");
	return {
		yards: passYards + rushYards,
		passYards,
		rushYards,
		yardsPerPlay: plays > 0 ? (passYards + rushYards) / plays : undefined,
		turnovers: total(team, "pssInt") + total(team, "fmbLost"),
		sacksAllowed: total(team, "pssSk"),
		penalties: total(team, "pen"),
		penaltyYards: total(team, "penYds"),
		possessionSeconds:
			possession === undefined ? undefined : possession * SECONDS_PER_MINUTE,
	};
};
