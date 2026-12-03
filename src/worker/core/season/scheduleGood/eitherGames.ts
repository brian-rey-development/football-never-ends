import type { Attempt, FinalizeContext } from "./state.ts";
import type { Level, MyTeam } from "./types.ts";

const getLevel = (
	{ numGamesDiv, numGamesConf }: FinalizeContext,
	t0: MyTeam,
	t1: MyTeam,
): Level => {
	if (numGamesDiv !== null && t0.seasonAttrs.did === t1.seasonAttrs.did) {
		return "div";
	} else if (
		numGamesConf !== null &&
		t0.seasonAttrs.cid === t1.seasonAttrs.cid &&
		(numGamesDiv === null || t0.seasonAttrs.did !== t1.seasonAttrs.did)
	) {
		return "conf";
	} else {
		return "other";
	}
};

export const getLevelByTid = (
	context: FinalizeContext,
	tid0: number,
	tid1: number,
) => getLevel(context, context.teamsByTid[tid0]!, context.teamsByTid[tid1]!);

const splitEitherGame = (
	{ tidsEither, scheduleCounts, tidsDoneTwoExcess }: Attempt,
	tid0: number,
	tid1: number,
	level: Level,
) => {
	// Already have an "either" game between these two teams, so instead make them a home and away each
	tidsEither.remove(tid0, tid1);

	// Swapping order for the 2nd one is irrelevant I think, but whatever
	tidsDoneTwoExcess.push([tid0, tid1], [tid1, tid0]);

	for (const tid of [tid0, tid1]) {
		const counts = scheduleCounts[tid]![level];
		counts.either -= 1;
		counts.home += 1;
		counts.away += 1;
	}
};

export const logAsEitherIfApplicable = (
	attempt: Attempt,
	tid0: number,
	tid1: number,
	level: Level,
) => {
	if (attempt.tidsEither.has(tid0, tid1)) {
		splitEitherGame(attempt, tid0, tid1, level);
		return;
	}

	// Record as an "either" game
	attempt.tidsEither.add(tid0, tid1);
	for (const tid of [tid0, tid1]) {
		attempt.scheduleCounts[tid]![level].either += 1;
	}
};
