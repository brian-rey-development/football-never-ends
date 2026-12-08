// One snap of a field game as the UI replays it. Positions are in yards, x from midfield toward the offense's goal and z toward the offense's right
export type FieldTrack = {
	offense: number[];
	defense: number[];
	frames: Int16Array;
	// What a 3D player acts out in each frame, kept apart so the flat view reads only positions
	poses: Int16Array;
};

export const TRACK_HZ = 30;
export const TRACK_PLAYERS = 22;
export const BALL_VALUES = 3;
// Hundredths of a yard, which fits the whole field with its end zones in 16 bits
export const TRACK_SCALE = 100;
export const TRACK_FRAME_VALUES = TRACK_PLAYERS * 2 + BALL_VALUES + 1;

// The field engine's animations and ball states, stored by their position in these lists
export const ANIMS = [
	"auto",
	"huddle",
	"ready",
	"stanceGun",
	"stanceQB",
	"stance2",
	"stance3",
	"block",
	"catch",
	"throw",
	"down",
	"dive",
	"kneel",
	"kick",
	"celebrate",
	"hold",
	"signal",
] as const;
export const BALL_STATES = ["dead", "held", "xfer", "air", "loose"] as const;

// Per player the facing, the animation clock and the animation with its down flag
export const PLAYER_POSE_VALUES = 3;
export const TRACK_POSE_VALUES = TRACK_PLAYERS * PLAYER_POSE_VALUES + 4;
// Thousandths of a radian and of a second
export const POSE_SCALE = 1000;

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

export const trackPose = (track: FieldTrack, index: number) => {
	const at = index * TRACK_POSE_VALUES;
	const value = (i: number) => track.poses[at + i]!;
	const ballAt = TRACK_PLAYERS * PLAYER_POSE_VALUES;
	const player = (_: unknown, i: number) => {
		const from = i * PLAYER_POSE_VALUES;
		return {
			face: value(from) / POSE_SCALE,
			animT: value(from + 1) / POSE_SCALE,
			anim: ANIMS[value(from + 2) >> 1]!,
			down: (value(from + 2) & 1) === 1,
		};
	};
	const land =
		value(ballAt + 1) === 1
			? {
					x: value(ballAt + 2) / TRACK_SCALE,
					z: value(ballAt + 3) / TRACK_SCALE,
				}
			: undefined;
	return {
		players: Array.from({ length: TRACK_PLAYERS }, player),
		ball: BALL_STATES[value(ballAt)]!,
		land,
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
