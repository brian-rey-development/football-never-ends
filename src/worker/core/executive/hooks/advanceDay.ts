import { PHASE } from "../../../../common/constants.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { hasFollowUp, runFollowUps } from "./followUps.ts";
import { currentGms } from "../kernel/store.ts";
import { resetWatch, setWatch, watchState } from "./watch.ts";

type DayCursor = {
	lid: number;
	season: number;
	// The next event eid at the end of the day before the last one, if seen
	previous: number | undefined;
	// The next event eid at the end of the last game day
	latest: number;
};

const FOLLOW_PHASES: ReadonlySet<Phase> = new Set([
	PHASE.REGULAR_SEASON,
	PHASE.AFTER_TRADE_DEADLINE,
]);

// In memory on purpose, a reload only widens the deadline window, which can
// suppress a quiet-deadline quote but never produce a false one
let cursor: DayCursor | undefined;

// The season whose first regular-season day has already been seen
let firstDaySeen: { lid: number; season: number } | undefined;

export const resetDayCursors = () => {
	cursor = undefined;
	firstDaySeen = undefined;
	resetWatch();
};

export const windowStart = (lid: number, season: number) =>
	cursor?.lid === lid && cursor.season === season ? cursor.previous : undefined;

const rotate = (latest: number): DayCursor => {
	const lid = g.get("lid");
	const season = g.get("season");
	const same = cursor?.lid === lid && cursor.season === season;
	return { lid, season, previous: same ? cursor!.latest : undefined, latest };
};

const claimFirstDay = () => {
	const lid = g.get("lid");
	const season = g.get("season");
	if (firstDaySeen?.lid === lid && firstDaySeen.season === season) {
		return false;
	}
	firstDaySeen = { lid, season };
	return true;
};

const followUpsDue = async () => {
	const known = watchState();
	if (known !== undefined) {
		return known;
	}
	const due = (await currentGms()).some(hasFollowUp);
	setWatch(due);
	return due;
};

// Runs after every simulated game day. A day with no follow-up in flight costs
// one counter read, because the watch is known from memory.
export const advanceDay = async () => {
	const phase = g.get("phase");
	if (!FOLLOW_PHASES.has(phase)) {
		return;
	}
	const regular = phase === PHASE.REGULAR_SEASON;
	if (regular) {
		cursor = rotate(await idb.cache.nextId("events"));
	}
	const firstDay = regular && claimFirstDay();
	if (await followUpsDue()) {
		await runFollowUps(await currentGms(), firstDay);
	}
};
