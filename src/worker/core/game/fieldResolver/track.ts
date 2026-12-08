import type { FieldPlayer, ReplayFrame, SnapOutcome } from "@fne/field";
import {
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

// The recording keeps its last frame, which shows how the play ended
export const toTrack = (
	{ frames: recorded }: Pick<SnapOutcome, "frames">,
	{ offense, defense }: Sides,
): FieldTrack => {
	const length = Math.ceil(recorded.length / STEP);
	const frames = new Int16Array(length * TRACK_FRAME_VALUES);
	for (let i = 0; i < length; i++) {
		const from = i === length - 1 ? recorded.length - 1 : i * STEP;
		encode(recorded[from]!, frames, i);
	}
	return {
		offense: offense.map((p) => p.id),
		defense: defense.map((p) => p.id),
		frames,
	};
};
