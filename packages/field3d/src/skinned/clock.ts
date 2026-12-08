import { CLIPS } from "./asset.generated.ts";
import type { ClipName, Layer } from "./types.ts";

const END_GUARD = 0.001;

export const durationOf = (clip: ClipName): number => CLIPS[clip].duration;

export function once(clip: ClipName, time: number, weight = 1): Layer {
	return {
		clip,
		weight,
		time: Math.min(Math.max(0, time), durationOf(clip) - END_GUARD),
	};
}

export function loop(clip: ClipName, time: number, weight = 1): Layer {
	const duration = durationOf(clip);
	return { clip, weight, time: ((time % duration) + duration) % duration };
}
