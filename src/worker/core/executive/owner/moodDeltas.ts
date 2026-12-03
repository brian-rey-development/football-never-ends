import type { OwnerMood } from "../../../../common/types/messages.ts";
import type {
	OwnerObjective,
	OwnerPlan,
	OwnerTraits,
} from "../../../../common/executiveTypes.ts";
import {
	expectedProfit,
	objectiveDeltas,
	salaryCapFactor,
} from "./objectives.ts";

const WINS_WEIGHT = 0.25;
const MISSED_PLAYOFFS = -0.2;
const PLAYOFF_RUN = 0.16;
const TITLE = 0.2;
export const MOOD_CAP = 1;

// Some sports are more random than others, so like a 60% winning percentage is more impressive then. I think it only matters a lot for baseball, so I picked that coeffiient by determining what factor is needed to make 110/162 wins as valuable as 70/82 wins, then adding a little more so like 95 win seasons are still pretty good.
const winsFactor = () => 1;

export const winsDelta = (won: number, numGames: number) =>
	(winsFactor() * (WINS_WEIGHT * (won - numGames / 2))) / (numGames / 2);

export const playoffsDelta = (
	playoffRoundsWon: number,
	numPlayoffRounds: number,
) => {
	if (playoffRoundsWon < 0) {
		return MISSED_PLAYOFFS;
	}
	if (playoffRoundsWon < numPlayoffRounds) {
		return (PLAYOFF_RUN / numPlayoffRounds) * playoffRoundsWon;
	}
	return TITLE;
};

// Bound only the top - can't win the game by doing only one thing, but you can lose it by neglecting one thing
export const capMoodDelta = (
	current: number,
	delta: number,
	cap: number = MOOD_CAP,
) => (current + delta > cap ? cap - current : delta);

// A season is judged against what the owner asked for, but a tenth of the old pull toward .500 stays, so that a team that is bad year after year costs the job eventually while its rank barely changes how a season is judged
const ABSOLUTE_SHARE = 0.1;
// An owner who did not ask for the playoffs is still a little disappointed by a miss, a tenth of what a missed goal costs
const UNASKED_MISS_SHARE = 0.1;
// Against an expectation, a win above or below par moves the mood five times as much as the old wins term, which was set against .500 and had to stay gentle because most of a team's distance from .500 is its roster. Against a forecast the gap is the GM's, and a gap of two and a half wins a year has to be able to cost the job.
export const EXPECTATION_SLOPE = 5;
// Each season the owner forgets three percent of the mood so far, so a long record counts for almost all of what it was worth while the first seasons of a long tenure count for a little less
export const MOOD_RETAIN = 0.97;
// With so little forgotten, a long run of good years would bank a mood no later decline could spend in a reasonable time, so in football each component tops out at 0.4, which a four-year run of beating the forecast by three wins fills and a later two-and-a-half-win decline spends within a few seasons, while a lower cap would also fire owners who only perform to their rank
export const FOOTBALL_MOOD_CAP = 0.4;

export type PlayoffStance = "asked" | "unasked" | "rebuilding";

const MISS_BY_STANCE: Record<PlayoffStance, number> = {
	asked: MISSED_PLAYOFFS,
	unasked: MISSED_PLAYOFFS * UNASKED_MISS_SHARE,
	rebuilding: 0,
};

// The wins an owner treats as par, which is the target pulled back toward .500 by the share of absolute pull that stays
export const expectedWins = (target: number, numGames: number) =>
	target + ABSOLUTE_SHARE * (numGames / 2 - target);

export const winsDeltaAgainst = (
	won: number,
	numGames: number,
	target: number,
) =>
	(winsFactor() *
		(WINS_WEIGHT *
			EXPECTATION_SLOPE *
			(won - expectedWins(target, numGames)))) /
	(numGames / 2);

export const playoffsDeltaFor = (
	playoffRoundsWon: number,
	numPlayoffRounds: number,
	stance: PlayoffStance,
) =>
	playoffRoundsWon < 0
		? MISS_BY_STANCE[stance]
		: playoffsDelta(playoffRoundsWon, numPlayoffRounds);

export type SeasonMoodInput = {
	won: number;
	numGames: number;
	playoffRoundsWon: number;
	numPlayoffRounds: number;
	// Millions of dollars, like a team season's profit
	profit: number;
	salaryCap: number;
	budget: boolean;
	// The objectives after they were judged, none in a league where owners set none
	objectives: readonly OwnerObjective[];
	owner: OwnerTraits;
	plan?: OwnerPlan;
};

const moneyDelta = (input: SeasonMoodInput) =>
	input.budget
		? (input.profit - expectedProfit(input.salaryCap)) /
			(100 * salaryCapFactor(input.salaryCap))
		: 0;

const stanceOf = (input: SeasonMoodInput): PlayoffStance => {
	if (input.objectives.some((o) => o.kind === "playoffRounds")) {
		return "asked";
	}
	return input.plan === "rebuild" ? "rebuilding" : "unasked";
};

const relativeDeltas = (input: SeasonMoodInput): OwnerMood => {
	const wins = input.objectives.find((o) => o.kind === "wins");
	return {
		wins: winsDeltaAgainst(
			input.won,
			input.numGames,
			wins?.kind === "wins" ? wins.target : input.numGames / 2,
		),
		playoffs: playoffsDeltaFor(
			input.playoffRoundsWon,
			input.numPlayoffRounds,
			stanceOf(input),
		),
		money: moneyDelta(input),
	};
};

// What one finished season does to the owner's mood. Without objectives it is the old math, wins against .500 and a missed postseason always costing the same, so sports and leagues where owners set no goals keep their mood.
export const seasonMoodDelta = (input: SeasonMoodInput): OwnerMood => {
	const base: OwnerMood =
		input.objectives.length === 0
			? {
					wins: winsDelta(input.won, input.numGames),
					playoffs: playoffsDelta(
						input.playoffRoundsWon,
						input.numPlayoffRounds,
					),
					money: moneyDelta(input),
				}
			: relativeDeltas(input);
	const goals = objectiveDeltas(input.objectives, input.owner);
	return {
		wins: base.wins + goals.wins,
		playoffs: base.playoffs + goals.playoffs,
		money: base.money + goals.money,
	};
};

// The mood after a season, each component first losing what the owner forgot and then gaining the delta, which is capped so the mood never passes its top. With a retain of 1 and the default cap nothing is forgotten and the cap is the old one, the behavior of the other sports.
export const carryMood = (
	mood: OwnerMood,
	delta: OwnerMood,
	retain: number = MOOD_RETAIN,
	cap: number = MOOD_CAP,
): { mood: OwnerMood; cappedDeltas: OwnerMood } => {
	const kept = {
		wins: mood.wins * retain,
		playoffs: mood.playoffs * retain,
		money: mood.money * retain,
	};
	const cappedDeltas = {
		wins: capMoodDelta(kept.wins, delta.wins, cap),
		playoffs: capMoodDelta(kept.playoffs, delta.playoffs, cap),
		money: capMoodDelta(kept.money, delta.money, cap),
	};
	return {
		mood: {
			wins: kept.wins + cappedDeltas.wins,
			playoffs: kept.playoffs + cappedDeltas.playoffs,
			money: kept.money + cappedDeltas.money,
		},
		cappedDeltas,
	};
};
