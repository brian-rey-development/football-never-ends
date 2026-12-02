export type Down = 1 | 2 | 3 | 4;

// yardsToGoal is the nflverse yardline_100, 1 at the goal line and 99 at the own goal line. halfSecondsLeft is the NFL-equivalent time left in the half, and without it the clock is ignored
export type SnapSituation = {
	down: Down;
	toGo: number;
	yardsToGoal: number;
	halfSecondsLeft?: number;
};

export type WinInput = {
	scoreDiff: number;
	secondsLeft: number;
	situation: SnapSituation;
	timeoutsOffense: number;
	timeoutsDefense: number;
	spread: number;
};
