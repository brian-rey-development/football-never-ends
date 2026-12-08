import type { FieldPlayer, ReplayFrame, SnapOutcome } from "@fne/field";
import {
	ANIMS,
	BALL_STATES,
	POSE_SCALE,
	TRACK_POSE_VALUES,
	TRACK_FRAME_VALUES,
	TRACK_HZ,
	TRACK_PLAYERS,
	TRACK_SCALE,
	type FieldTrack,
} from "../../../../common/fieldTrack.ts";

const RECORDED_HZ = 60;
const STEP = RECORDED_HZ / TRACK_HZ;
const RECORDED_VALUES = 7;

type Sides = {
	offense: readonly Pick<FieldPlayer, "id">[];
	defense: readonly Pick<FieldPlayer, "id">[];
};

const INT16_MAX = 32_767;
const clampInt = (v: number) =>
	Math.max(-INT16_MAX, Math.min(INT16_MAX, Math.round(v)));
// Typed so that an animation the lists do not know fails to compile
const animCode = (anim: (typeof ANIMS)[number]) => ANIMS.indexOf(anim);
const ballCode = (state: (typeof BALL_STATES)[number]) =>
	BALL_STATES.indexOf(state);

const playerPose = ({ f, a }: ReplayFrame, i: number) => {
	const at = i * RECORDED_VALUES;
	const face = f[at + 2]!;
	return [
		Math.atan2(Math.sin(face), Math.cos(face)) * POSE_SCALE,
		f[at + 5]! * POSE_SCALE,
		animCode(a[i]!) * 2 + (f[at + 6]! > 0 ? 1 : 0),
	].map(clampInt);
};

const encodePose = (recorded: ReplayFrame, into: Int16Array, frame: number) => {
	const { s, land } = recorded;
	const players = Array.from({ length: TRACK_PLAYERS }, (_, i) =>
		playerPose(recorded, i),
	).flat();
	const ball = [
		ballCode(s),
		land ? 1 : 0,
		clampInt((land?.[0] ?? 0) * TRACK_SCALE),
		clampInt((land?.[1] ?? 0) * TRACK_SCALE),
	];
	into.set([...players, ...ball], frame * TRACK_POSE_VALUES);
};

const encode = ({ f, b, c }: ReplayFrame, into: Int16Array, frame: number) => {
	const at = frame * TRACK_FRAME_VALUES;
	const positions = Array.from({ length: TRACK_PLAYERS }, (_, i) => [
		f[i * RECORDED_VALUES]!,
		f[i * RECORDED_VALUES + 1]!,
	]).flat();
	const yards = [...positions, b[0], b[1], b[2]];
	into.set(
		yards.map((v) => Math.round(v * TRACK_SCALE)),
		at,
	);
	into[at + yards.length] = c;
};

// The recording keeps its last frame, which shows how everyone was left
export const toTrack = (
	{ frames: live, aftermath }: Pick<SnapOutcome, "frames" | "aftermath">,
	{ offense, defense }: Sides,
): FieldTrack => {
	const recorded = [...live, ...aftermath];
	const length = Math.ceil(recorded.length / STEP);
	const frames = new Int16Array(length * TRACK_FRAME_VALUES);
	const poses = new Int16Array(length * TRACK_POSE_VALUES);
	for (let i = 0; i < length; i++) {
		const from = i === length - 1 ? recorded.length - 1 : i * STEP;
		encode(recorded[from]!, frames, i);
		encodePose(recorded[from]!, poses, i);
	}
	return {
		offense: offense.map((p) => p.id),
		defense: defense.map((p) => p.id),
		frames,
		poses,
	};
};
