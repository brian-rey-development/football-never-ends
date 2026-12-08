import { expect, test } from "vitest";
import {
	ANIMS,
	TRACK_FRAME_VALUES,
	TRACK_POSE_VALUES,
	type FieldTrack,
} from "../../../common/fieldTrack.ts";
import { LINE_UP_MS } from "./fieldGame.ts";
import { lineUpAt, tagsFor } from "./preSnap.ts";
import { huddleAt, sceneAt } from "./scene3d.ts";

const track = (): FieldTrack => {
	const frames = new Int16Array(2 * TRACK_FRAME_VALUES);
	const poses = new Int16Array(2 * TRACK_POSE_VALUES);
	frames.set([1000, 500], 0);
	frames.set([1000, 500], TRACK_FRAME_VALUES);
	poses.set([0, 0, ANIMS.indexOf("block") * 2], 0);
	return {
		offense: Array.from({ length: 11 }, (_, i) => i),
		defense: Array.from({ length: 11 }, (_, i) => 100 + i),
		frames,
		poses,
	};
};

const set = sceneAt(track(), 0, 1);
const huddle = huddleAt(30, 1, 0);
const at = (ms: number) => lineUpAt(set, huddle.players, ms);

test("the teams leave the huddle from where they stood and reach their spots before the snap", () => {
	expect(at(-LINE_UP_MS).players[0]!.x).toBeCloseTo(huddle.players[0]!.x);
	const walking = at(-LINE_UP_MS + 600).players[0]!;
	expect(walking.x).toBeGreaterThan(huddle.players[0]!.x);
	expect(walking.x).toBeLessThan(set.players[0]!.x);
	expect(walking.vx).toBeGreaterThan(0);
	expect(walking.anim).toBe("auto");
});

test("they stand set for a moment before the ball is snapped", () => {
	const [first] = at(-400).players;
	expect(first).toMatchObject({
		x: set.players[0]!.x,
		z: set.players[0]!.z,
		vx: 0,
		anim: "block",
	});
});

test("with nobody on the field before, they are simply set", () => {
	const [first] = lineUpAt(set, undefined, -LINE_UP_MS).players;
	expect(first!.x).toBe(set.players[0]!.x);
	expect(first!.vx).toBe(0);
});

test("the men to read are named before the snap and the man with the ball after it", () => {
	expect(tagsFor(set, "set")).toEqual([
		0, 1, 2, 3, 4, 5, 15, 16, 17, 18, 19, 20, 21,
	]);
	const held = {
		...set,
		carrier: 1,
		ball: { ...set.ball, state: "held" as const },
	};
	expect(tagsFor(held, "live")).toEqual([1]);
});

test("a ball in the air names the receiver nearest to where it comes down", () => {
	const players = set.players.map((p, i) => ({ ...p, x: i, z: 0 }));
	const thrown = {
		...set,
		players,
		land: { x: 3.2, z: 0 },
		ball: { ...set.ball, state: "air" as const },
	};
	expect(tagsFor(thrown, "live")).toEqual([3]);
});
