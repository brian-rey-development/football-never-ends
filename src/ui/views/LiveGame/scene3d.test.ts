import { expect, test } from "vitest";
import {
	ANIMS,
	TRACK_FRAME_VALUES,
	TRACK_POSE_VALUES,
	type FieldTrack,
} from "../../../common/fieldTrack.ts";
import { linesOf, sceneAt } from "./scene3d.ts";

// Two frames in which the first player runs one yard toward the offense's goal and 0.5 to its right
const track = (): FieldTrack => {
	const frames = new Int16Array(2 * TRACK_FRAME_VALUES);
	const poses = new Int16Array(2 * TRACK_POSE_VALUES);
	frames.set([1000, 500], 0);
	frames.set([1100, 550], TRACK_FRAME_VALUES);
	poses.set([0, 0, ANIMS.indexOf("block") * 2], 0);
	return {
		offense: Array.from({ length: 11 }, (_, i) => i),
		defense: Array.from({ length: 11 }, (_, i) => 100 + i),
		frames,
		poses,
	};
};

const BETWEEN_MS = 1000 / 60;

test("a moment between two frames is read from both", () => {
	const [first] = sceneAt(track(), BETWEEN_MS, 1).players;
	expect(first!.x).toBeCloseTo(10.5);
	expect(first!.z).toBeCloseTo(5.25);
	expect(first!.vx).toBeCloseTo(30);
	expect(first!.anim).toBe("block");
});

test("an offense going the other way is turned half a circle", () => {
	const scene = sceneAt(track(), BETWEEN_MS, 0);
	const [first] = scene.players;
	expect(first!.x).toBeCloseTo(-10.5);
	expect(first!.z).toBeCloseTo(-5.25);
	expect(first!.vx).toBeCloseTo(-30);
	expect(Math.cos(first!.face)).toBeCloseTo(-1);
	expect(scene.direction).toBe(-1);
});

test("the lines follow the offense and the goal line stands in for a line to gain", () => {
	expect(linesOf(track(), 1, 10)).toEqual({ scrimmage: 0, firstDown: 10 });
	expect(linesOf(track(), 0, 10).firstDown).toBe(-10);
	expect(linesOf(track(), 1, 50).firstDown).toBeUndefined();
});
