// One snap of a field game as the UI replays it. Positions are in yards, x from midfield toward the offense's goal and z toward the offense's right
export type FieldTrack = {
	offense: number[];
	defense: number[];
	frames: Int16Array;
};

export const TRACK_HZ = 30;
export const TRACK_PLAYERS = 22;
export const BALL_VALUES = 3;
// Hundredths of a yard, which fits the whole field with its end zones in 16 bits
export const TRACK_SCALE = 100;
export const TRACK_FRAME_VALUES = TRACK_PLAYERS * 2 + BALL_VALUES + 1;

export const trackLength = (track: FieldTrack) =>
	track.frames.length / TRACK_FRAME_VALUES;

export const trackFrame = (track: FieldTrack, index: number) => {
	const at = index * TRACK_FRAME_VALUES;
	const value = (i: number) => track.frames[at + i]! / TRACK_SCALE;
	const ballAt = TRACK_PLAYERS * 2;
	return {
		players: Array.from(
			{ length: TRACK_PLAYERS },
			(_, i) => [value(i * 2), value(i * 2 + 1)] as const,
		),
		ball: [value(ballAt), value(ballAt + 1), value(ballAt + 2)],
		// Which of the 22 holds the ball, -1 while nobody does
		carrier: track.frames[at + ballAt + BALL_VALUES]!,
	};
};

// The events that end a snap the field resolved, one for each of its tracks and in the same order
const SNAP_EVENTS: ReadonlySet<string> = new Set([
	"run",
	"passComplete",
	"passIncomplete",
	"sack",
	"interception",
]);

export const endsSnap = (event: { type: string }) =>
	SNAP_EVENTS.has(event.type);

// Which track belongs to the play the playback is on, looking ahead so it can start at the snap. A play that never reached the field, a kick or a foul before the snap, has none
export const trackIndexAt = (
	events: readonly { type: string }[],
	processed: number,
) => {
	const start = events
		.slice(0, processed)
		.findLastIndex((e) => e.type === "clock");
	if (start < 0) {
		return undefined;
	}
	const next = events.findIndex((e, i) => i > start && e.type === "clock");
	const play = events.slice(start, next < 0 ? undefined : next);
	return play.some(endsSnap)
		? events.slice(0, start).filter(endsSnap).length
		: undefined;
};

export const trackMs = (track: FieldTrack) =>
	(trackLength(track) / TRACK_HZ) * 1000;

// The first animation frame can be stamped before the clock was read, so the time can start below zero
export const frameAtMs = (elapsedMs: number, length: number) =>
	Math.min(length - 1, Math.max(0, Math.floor((elapsedMs * TRACK_HZ) / 1000)));
