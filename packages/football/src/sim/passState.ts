import { strategyScale } from "./fourthDownRules.ts";

// Upper edges, in minutes of a 15 minute quarter, of the time buckets the pass is fitted by in the last two minutes of a half. The NFL throws deeper, completes less and is picked off more as the clock runs out, and the change is in the last half minute: the air yards of a trailing offense at the end of a game average 19 in the last quarter minute, 14 in the next, 11 in the second half minute and 9 from the first to the second minute, where the rest of the game averages 8.
export const PASS_STATE_EDGES = [0.25, 0.5, 1, 2] as const;
export const PASS_STATE_BUCKETS = PASS_STATE_EDGES.length;

// At the end of the game the state also depends on how far the offense trails: by a score or less, by more than a score, or not at all (tied or ahead). At the end of the first half it does not, the NFL passes alike whether or not it trails.
export const PASS_STATE_DEFICITS = 3;
const ONE_SCORE_POINTS = 8;

export const PASS_STATE_COUNT =
	PASS_STATE_BUCKETS + PASS_STATE_BUCKETS * PASS_STATE_DEFICITS;

export type PassStateSituation = {
	quarter: number;
	numPeriods: number;
	minutesLeft: number;
	quarterMinutes: number;
	scoreDiff: number;
};

// The last of the time buckets, after which no pass has a state
export const passStateWindowMinutes = (quarterMinutes: number) =>
	PASS_STATE_EDGES[PASS_STATE_BUCKETS - 1]! * strategyScale(quarterMinutes);

const bucketOf = (minutesLeft: number, quarterMinutes: number) => {
	const scale = strategyScale(quarterMinutes);
	const bucket = PASS_STATE_EDGES.findIndex(
		(edge) => minutesLeft <= edge * scale,
	);
	return bucket === -1 ? undefined : bucket;
};

// A tied offense and a leading one share a cell because the NFL has too few passes of either to give each its own. In the last two minutes of the game the three seasons hold 18, 33, 67 and 111 tied passes and 3, 1, 6 and 101 leading ones, from the last quarter minute out to the second minute, against 217, 278, 593 and 1374 for a trailing offense, and the leaders there mostly kneel. In the first half a deficit cell of its own did not help either, held-out log-likelihood of the three seasons -2.6, -3.8 and +2.3 against pooling for the air yards, the completion and the interception (check-pass-state.ts).
export const deficitOf = (scoreDiff: number) => {
	if (scoreDiff >= 0) {
		return 2;
	}
	return -scoreDiff <= ONE_SCORE_POINTS ? 0 : 1;
};

export type PassStateCell = {
	endOfGame: boolean;
	bucket: number;
	deficit: number;
};

// The state a pass is thrown in, or undefined outside the last two minutes of the first half and of the game. Overtime has no state because the NFL log keeps regulation only.
export const passStateCell = (
	s: PassStateSituation,
): PassStateCell | undefined => {
	const bucket = bucketOf(s.minutesLeft, s.quarterMinutes);
	if (bucket === undefined) {
		return undefined;
	}
	if (s.quarter === s.numPeriods / 2) {
		return { endOfGame: false, bucket, deficit: 0 };
	}
	if (s.quarter === s.numPeriods) {
		return { endOfGame: true, bucket, deficit: deficitOf(s.scoreDiff) };
	}
	return undefined;
};

const passStateIndexOf = (c: PassStateCell) =>
	c.endOfGame
		? PASS_STATE_BUCKETS + c.bucket * PASS_STATE_DEFICITS + c.deficit
		: c.bucket;

export const passStateIndex = (s: PassStateSituation) => {
	const cell = passStateCell(s);
	return cell === undefined ? undefined : passStateIndexOf(cell);
};
