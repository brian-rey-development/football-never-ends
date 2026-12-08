import type { MatchView, ViewFrame } from "@fne/field3d";
import { expect, test } from "vitest";
import {
	TRACK_FRAME_VALUES,
	TRACK_POSE_VALUES,
	type FieldTrack,
} from "../../../common/fieldTrack.ts";
import { LINE_UP_MS } from "./fieldGame.ts";
import { createStageDriver, type StageInput } from "./stageDriver.ts";

const FRAMES = 60;

// The first man runs ten yards over two seconds
const track = (): FieldTrack => {
	const frames = new Int16Array(FRAMES * TRACK_FRAME_VALUES);
	for (let i = 0; i < FRAMES; i += 1) {
		frames.set([(1000 * i) / (FRAMES - 1), 0], i * TRACK_FRAME_VALUES);
	}
	return {
		offense: Array.from({ length: 11 }, (_, i) => i),
		defense: Array.from({ length: 11 }, (_, i) => 100 + i),
		frames,
		poses: new Int16Array(FRAMES * TRACK_POSE_VALUES),
	};
};

const input = (over: Partial<StageInput> = {}): StageInput => ({
	live: {
		index: 0,
		track: track(),
		paused: false,
		pace: 1,
		jerseys: new Map(),
	},
	offense: 1,
	toGo: 10,
	scrimmage: 50,
	waiting: false,
	names: true,
	teams: [
		{ abbrev: "A", region: "A", name: "A", players: [] },
		{ abbrev: "B", region: "B", name: "B", players: [] },
	],
	...over,
});

const recording = () => {
	const shown: ViewFrame[] = [];
	const view = {
		show: (frame: ViewFrame) => shown.push(frame),
		rest: () => {},
	} as unknown as MatchView;
	return { drive: createStageDriver(view), shown };
};

test("the ball is not snapped until the teams have lined up", () => {
	const { drive, shown } = recording();
	drive(input(), LINE_UP_MS - 100);
	expect(shown.at(-1)!.players[0]!.x).toBeCloseTo(0);
	drive(input(), 1100);
	expect(shown.at(-1)!.players[0]!.x).toBeGreaterThan(4);
});

test("names follow the setting", () => {
	const { drive, shown } = recording();
	drive(input(), 100);
	expect(shown.at(-1)!.tags).toHaveLength(13);
	drive(input({ names: false }), 100);
	expect(shown.at(-1)!.tags).toEqual([]);
});

test("a paused snap holds where it is", () => {
	const { drive, shown } = recording();
	drive(input(), LINE_UP_MS + 500);
	const x = shown.at(-1)!.players[0]!.x;
	const paused = input();
	drive({ ...paused, live: { ...paused.live!, paused: true } }, 500);
	expect(shown.at(-1)!.players[0]!.x).toBeCloseTo(x);
});

test("calling the defense, the camera stands behind it and stays there", () => {
	const { drive, shown } = recording();
	drive(input({ calling: "defense" }), 100);
	expect(shown.at(-1)!.eye).toBe(-shown.at(-1)!.direction);
	drive(input(), 100);
	expect(shown.at(-1)!.eye).toBe(-shown.at(-1)!.direction);
});

test("calling the offense, or just watching, it follows the ball's way", () => {
	const { drive, shown } = recording();
	drive(input({ calling: "offense" }), 100);
	expect(shown.at(-1)!.eye).toBe(shown.at(-1)!.direction);
});
