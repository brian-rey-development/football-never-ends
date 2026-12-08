import type { CLIPS } from "./asset.generated.ts";

export type ClipName = keyof typeof CLIPS;

export interface Layer {
	clip: ClipName;
	time: number;
	weight: number;
}

export type Grip = "carry" | "throw" | "palms" | "rightPalm";

export interface BallGrip {
	from: Grip;
	to: Grip;
	mix: number;
}

export interface Placement {
	x: number;
	z: number;
	face: number;
}

export interface SkinnedFrame {
	lower: readonly Layer[];
	upper: readonly Layer[];
	ball: BallGrip;
	place: Placement;
	/** Radians the chest is turned away from the hips. */
	twist: number;
}
