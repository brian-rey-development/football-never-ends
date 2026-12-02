import type { State } from "./PlayState.ts";
import { type TeamNum } from "../../playByPlay.ts";
import { choiceWith, type Rng } from "@fne/kernel";

// Beyond this yard line, teams will want to try an untimed down at the end of the half if there was a defensive penalty
const SCORING_RANGE_END_OF_HALF = 40;

// The first factor that differs decides, so a later factor only breaks ties of the ones before it
const lexicographicMax = (a: number[], b: number[]) => {
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) {
			return a[i]! > b[i]! ? a : b;
		}
	}
	return a;
};

type Judge = {
	t: TeamNum;
	t2: TeamNum;
	initialState: State;
	timeExpiredAtEndOfHalf: boolean;
	gameCanEndAtEndOfPeriod: boolean;
};

type Scored = [number, number];

// Positive when the factor favors team t, negative when it favors the other
const sideOf = (judge: Judge, team: TeamNum | undefined) => {
	if (team === judge.t) {
		return 1;
	}
	return team === judge.t2 ? -1 : 0;
};

// Does not handle situation where a tie is particularly desirable or not desirable for a team
const overtimeScore = ({ t, t2 }: Judge, state: State) => {
	if (state.overtimeState !== "over") {
		return 0;
	}
	return Math.sign(state.pts[t] - state.pts[t2]);
};

// Touchdown or 2 point conversion
const tdScore = ({ t, t2 }: Judge, scored: Scored) => {
	if (scored[t] === 6 || scored[t] === 2) {
		return scored[t];
	}
	return scored[t2] === -6 || scored[t2] === -2 ? -scored[t2] : 0;
};

// A missed extra point is great for the defense and horrible for the offense
const missedXPScore = ({ t, t2 }: Judge, state: State) => {
	if (state.missedXP === t) {
		return -1;
	}
	return state.missedXP === t2 ? 1 : 0;
};

const anyScore = ({ t, t2 }: Judge, scored: Scored) => {
	if (scored[t] > 0) {
		return scored[t];
	}
	return scored[t2] > 0 ? -scored[t2] : 0;
};

// An untimed down at the end of the game is good for a team losing or tied within a score and bad for one winning. At the end of the half it is good only for a team that did not score and is in range, since otherwise it can only lead to a turnover. Only an accepted penalty gives one
const untimedPossessionScore = (judge: Judge, state: State, scored: Scored) => {
	const { t, t2 } = judge;
	if (!judge.timeExpiredAtEndOfHalf || !state.playUntimedPossession) {
		return 0;
	}
	const pointsDown = state.pts[t2] - state.pts[t];
	if (judge.gameCanEndAtEndOfPeriod) {
		if (state.o === t && pointsDown >= 0 && pointsDown <= 8) {
			return 1;
		}
		return pointsDown < 0 ? -1 : 0;
	}
	if (scored[t] !== 0) {
		return 0;
	}
	return state.o === t && state.scrimmage >= SCORING_RANGE_END_OF_HALF ? 1 : -1;
};

const changeOfPossessionScore = (
	{ t, t2, initialState }: Judge,
	state: State,
) => {
	if (state.o === t && initialState.o !== t) {
		return 1;
	}
	return state.o === t2 && initialState.o !== t2 ? -1 : 0;
};

// A first down without moving backwards
const firstDownScore = (judge: Judge, state: State) => {
	const { initialState } = judge;
	const gained =
		state.o === initialState.o &&
		state.down === 1 &&
		initialState.down > 1 &&
		state.scrimmage >= initialState.scrimmage;
	return gained ? sideOf(judge, state.o) : 0;
};

// Defense likes offense having 4th and long (or, close to the offense's endzone, any 4th down)
const fourthAndLongScore = ({ t }: Judge, state: State) => {
	if (state.down !== 4 || (state.scrimmage > 35 && state.toGo <= 2)) {
		return 0;
	}
	return state.o === t ? -1 : 1;
};

// Field position, down and distance, each from team t's side of the ball
const fieldScores = (judge: Judge, state: State) => {
	const side = sideOf(judge, state.o);
	if (side === 0) {
		return [0, 0, 0];
	}
	return side === 1
		? [state.scrimmage, -state.down, -state.toGo]
		: [-state.scrimmage, state.down, state.toGo];
};

// The factors in order of importance, so a later one only breaks ties of the ones before it
const scoreOf = (judge: Judge, state: State) => {
	const { initialState } = judge;
	const scored = ([0, 1] as const).map(
		(team) => state.pts[team] - initialState.pts[team],
	) as Scored;
	return [
		overtimeScore(judge, state),
		tdScore(judge, scored),
		missedXPScore(judge, state),
		sideOf(judge, state.madeLateFG),
		untimedPossessionScore(judge, state, scored),
		changeOfPossessionScore(judge, state),
		firstDownScore(judge, state),
		anyScore(judge, scored),
		fourthAndLongScore(judge, state),
		...fieldScores(judge, state),
	];
};

const bestScoresOf = (scores: ReturnType<typeof scoreOf>[]) => {
	const bestScoreString = JSON.stringify(scores.reduce(lexicographicMax));
	return scores.filter((score) => JSON.stringify(score) === bestScoreString);
};

// Ties between the best results are broken at random
export const getBestPenaltyResult = <
	T extends {
		state: State;
	},
>(
	rng: Rng,
	results: T[],
	initialState: State,
	t: TeamNum,
	timeExpiredAtEndOfHalf: boolean,
	gameCanEndAtEndOfPeriod: boolean,
): T => {
	// Penalties on both teams are enforced automatically, with one result
	if (results.length === 1) {
		return results[0]!;
	}
	const t2: TeamNum = t === 0 ? 1 : 0;
	const judge = {
		t,
		t2,
		initialState,
		timeExpiredAtEndOfHalf,
		gameCanEndAtEndOfPeriod,
	};
	const scores = results.map(({ state }) => scoreOf(judge, state));
	// Referential equality finds the index of the chosen score
	const bestIndex = scores.indexOf(choiceWith(rng, bestScoresOf(scores)));
	const bestResult = results[bestIndex];
	if (bestResult === undefined) {
		throw new Error("Should never happen");
	}
	return bestResult;
};
