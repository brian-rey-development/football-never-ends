import { orderBy } from "../../../../common/utils.ts";
import { getLevelByTid, logAsEitherIfApplicable } from "./eitherGames.ts";
import type {
	Attempt,
	FinalizeContext,
	ScheduleCounts,
	SkippedGameCounts,
} from "./state.ts";

const countScheduledGames = (row: ScheduleCounts[number]) =>
	Object.values(row).reduce(
		(sum, { home, away, either }) => sum + home + away + either,
		0,
	);

// One more pass to try to schedule games between teams that don't have a full schedule, regardless of constraints. This can happen if divs are unbalanced, in the initial setup of scheduleCounts. Might be better to calculate this up front and have a separate "level" (not div/conf/other) representing "# of games that don't fit, so just schedule anyone" but oh well, this works about the same as that and is easier. This just treats any "missing games" (scheduleCounts doesn't add up to numGames) the same as skipped games.
export const skipMissingGames = (
	{ settings }: FinalizeContext,
	{ scheduleCounts, skippedGameCounts }: Attempt,
) => {
	for (const [tidString, row] of Object.entries(scheduleCounts)) {
		const tid = Number.parseInt(tidString);
		const scheduled = countScheduledGames(row) + skippedGameCounts.get(tid);
		const numGamesNeeded = settings.numGames - scheduled;
		if (numGamesNeeded > 0) {
			skippedGameCounts.add(tid, numGamesNeeded);
		}
	}
};

// Put teams skipped multiple times in the front, so we don't get stuck with them at the end and have to skip a game
const orderSkippedGameTids = (skippedGameCounts: SkippedGameCounts) => {
	const countsInfo = orderBy(
		Array.from(skippedGameCounts.entries()).map(([tid, count]) => ({
			tid,
			count,
		})),
		"count",
		"desc",
	);
	const skippedGameTidsOrdered: number[] = [];
	for (const { tid, count } of countsInfo) {
		for (let i = 0; i < count; i++) {
			skippedGameTidsOrdered.push(tid);
		}
	}
	return skippedGameTidsOrdered;
};

// Are any teams skipped multiple times? If so, need to be careful they don't play themselves
const takeFirstOtherTid = (tids: number[], tid0: number | undefined) => {
	let tid1: number | undefined;

	let found = false;
	const remaining = tids.filter((tid) => {
		if (found) {
			return true;
		}

		if (tid !== tid0) {
			tid1 = tid;
			found = true;
			return false;
		}

		return true;
	});

	return { tid1, remaining };
};

// If two team skipped games (must be due to div/conf constraints, since other constraint can only skip one), make them play each other. Better than uneven game count.
export const pairSkippedGames = (ctx: FinalizeContext, attempt: Attempt) => {
	if (attempt.skippedGameCounts.size < 2) {
		return;
	}

	let skippedGameTidsOrdered = orderSkippedGameTids(attempt.skippedGameCounts);
	while (skippedGameTidsOrdered.length >= 2) {
		const tid0 = skippedGameTidsOrdered.pop();
		const { tid1, remaining } = takeFirstOtherTid(skippedGameTidsOrdered, tid0);
		skippedGameTidsOrdered = remaining;

		if (tid0 === undefined || tid1 === undefined || tid0 === tid1) {
			break;
		}

		const level = getLevelByTid(ctx, tid0, tid1);
		logAsEitherIfApplicable(attempt, tid0, tid1, level);
	}
};
