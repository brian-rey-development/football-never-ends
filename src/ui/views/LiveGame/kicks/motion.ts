import {
	ANIMS,
	BALL_STATES,
	POSE_SCALE,
	TRACK_FRAME_VALUES,
	TRACK_HZ,
	TRACK_POSE_VALUES,
	TRACK_SCALE,
	type FieldTrack,
} from "../../../../common/fieldTrack.ts";
import { kickoff, punt } from "./deepKick.ts";
import type { Kick } from "./kick.ts";
import type { BallKey, Key, Motion } from "./paths.ts";
import { placeKick } from "./placeKick.ts";

const MIDFIELD = 50;
const KICKING = 11;
// Slower than this a man keeps facing the way his side lined up
const TURNS_AT = 0.5;

const choreograph = (kick: Kick): Motion => {
	const x = kick.scrimmage - MIDFIELD;
	if (kick.type === "place") {
		return placeKick(x, kick.made);
	}
	return kick.type === "punt" ? punt(x, kick) : kickoff(x, kick);
};

// The two keys around a moment and how far between them it falls
const around = <T extends { t: number }>(keys: readonly T[], t: number) => {
	const next = keys.findIndex((key) => key.t > t);
	const at = next < 0 ? keys.length - 1 : Math.max(0, next - 1);
	const a = keys[at]!;
	const b = keys[at + 1] ?? a;
	const share = b.t === a.t ? 0 : Math.max(0, (t - a.t) / (b.t - a.t));
	return { a, b, at, share: Math.min(1, share) };
};

const mix = (a: number, b: number, share: number) => a + (b - a) * share;

const playerAt = (keys: Key[], t: number, side: number) => {
	const { a, b, at, share } = around(keys, t);
	const [dx, dz] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
	const speed = b.t === a.t ? 0 : Math.hypot(dx, dz) / (b.t - a.t);
	const set = keys.slice(0, at + 1).findLast((key) => key.anim) ?? a;
	return {
		x: mix(a.at[0], b.at[0], share),
		z: mix(a.at[1], b.at[1], share),
		face: speed > TURNS_AT ? Math.atan2(dz, dx) : side,
		animT: Math.max(0, t - set.t),
		anim: set.anim ?? "auto",
		down: !!set.down,
	};
};

const ballAt = (keys: BallKey[], t: number) => {
	const { a, b, share } = around(keys, t);
	const rise = 4 * (a.peak ?? 0) * share * (1 - share);
	return {
		state: a.state,
		carrier: a.carrier ?? -1,
		at: [
			mix(a.at[0], b.at[0], share),
			mix(a.at[1], b.at[1], share) + rise,
			mix(a.at[2], b.at[2], share),
		],
	};
};

const frameAt = ({ players, ball }: Motion, t: number) => {
	const men = players.map((keys, i) =>
		playerAt(keys, t, i < KICKING ? 0 : Math.PI),
	);
	const held = ballAt(ball, t);
	const spots = [...men.flatMap((m) => [m.x, m.z]), ...held.at].map((v) =>
		Math.round(v * TRACK_SCALE),
	);
	const poses = men.flatMap((m) => [
		Math.round(m.face * POSE_SCALE),
		Math.round(m.animT * POSE_SCALE),
		ANIMS.indexOf(m.anim) * 2 + (m.down ? 1 : 0),
	]);
	return {
		frame: [...spots, held.carrier],
		pose: [...poses, BALL_STATES.indexOf(held.state), 0, 0, 0],
	};
};

// A kick drawn as a track, so both views play it the way they play a snap from the field
export const kickMotion = (
	kick: Kick,
): Pick<FieldTrack, "frames" | "poses"> => {
	const motion = choreograph(kick);
	const length = Math.ceil(motion.seconds * TRACK_HZ) + 1;
	const frames = new Int16Array(length * TRACK_FRAME_VALUES);
	const poses = new Int16Array(length * TRACK_POSE_VALUES);
	for (let i = 0; i < length; i += 1) {
		const { frame, pose } = frameAt(motion, i / TRACK_HZ);
		frames.set(frame, i * TRACK_FRAME_VALUES);
		poses.set(pose, i * TRACK_POSE_VALUES);
	}
	return { frames, poses };
};
