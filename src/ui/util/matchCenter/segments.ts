import type { MatchEvent, Pair, Segment, SnapEvent } from "./types.ts";

const DEFAULT_TIMEOUTS = 3;

type Cursor = {
	segments: Segment[];
	score: Pair<number>;
	timeouts: Pair<number>;
};

const open = (cursor: Cursor, snap: SnapEvent) => {
	const last = cursor.segments.at(-1);
	if (last) {
		last.closed = true;
	}
	cursor.segments.push({
		snap,
		events: [],
		scoreBefore: [...cursor.score],
		points: [0, 0],
		timeouts: [...cursor.timeouts],
		offenseStats: new Map(),
		closed: false,
	});
};

const score = (cursor: Cursor, t: number, amt: number) => {
	cursor.score[t === 0 ? 0 : 1] += amt;
	const last = cursor.segments.at(-1);
	if (last) {
		last.points[t === 0 ? 0 : 1] += amt;
	}
};

const trackStat = (
	cursor: Cursor,
	e: Extract<MatchEvent, { type: "stat" }>,
) => {
	if (e.s === "pts") {
		score(cursor, e.t, e.amt);
	}
	const last = cursor.segments.at(-1);
	if (last?.snap.t === e.t) {
		last.offenseStats.set(e.s, (last.offenseStats.get(e.s) ?? 0) + e.amt);
	}
};

const trackTimeouts = (cursor: Cursor, e: MatchEvent) => {
	if (e.type === "timeouts") {
		cursor.timeouts = [...e.timeouts];
	} else if (e.type === "timeout") {
		cursor.timeouts[e.t] = e.numLeft;
	}
};

const consume = (cursor: Cursor, e: MatchEvent) => {
	if (e.type === "clock") {
		open(cursor, e);
		return;
	}
	if (e.type === "stat") {
		trackStat(cursor, e);
		return;
	}
	trackTimeouts(cursor, e);
	cursor.segments.at(-1)?.events.push(e);
};

// Each segment is one snap and everything up to the next snap. Built with local mutation for linear time, since this reruns on every play of the live game
export const toSegments = (events: readonly MatchEvent[]): Segment[] => {
	const cursor: Cursor = {
		segments: [],
		score: [0, 0],
		timeouts: [DEFAULT_TIMEOUTS, DEFAULT_TIMEOUTS],
	};
	for (const e of events) {
		consume(cursor, e);
	}
	const last = cursor.segments.at(-1);
	if (last && events.some((e) => e.type === "gameOver")) {
		last.closed = true;
	}
	return cursor.segments;
};
