import { expect, test } from "vitest";
import {
	ANIMS,
	TRACK_FRAME_VALUES,
	TRACK_POSE_VALUES,
	type FieldTrack,
} from "../../../common/fieldTrack.ts";
import { openingLineup } from "./lineup.ts";
import { huddleAt, linesOf, sceneAt } from "./scene3d.ts";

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

test("a celebration goes on after the recording ends", () => {
	const [first] = sceneAt(track(), 1000, 1).players;
	const [later] = sceneAt(track(), 3000, 1).players;
	expect(later!.animT - first!.animT).toBeCloseTo(2);
});

test("between plays the offense huddles behind the new spot, facing in, with the defense across from it", () => {
	const scene = huddleAt(30, 1, 0);
	expect(scene.players).toHaveLength(22);
	const offense = scene.players.slice(0, 11);
	const defense = scene.players.slice(11);
	expect(Math.max(...offense.map((p) => p.x))).toBeLessThan(-20);
	expect(Math.min(...defense.map((p) => p.x))).toBeGreaterThan(-20);
	expect(new Set(offense.map((p) => p.anim))).toEqual(new Set(["huddle"]));
	expect(scene.ball).toMatchObject({ x: -20, state: "dead" });
});

test("a huddle going the other way is on the other side of the field", () => {
	expect(huddleAt(30, 0, 0).ball.x).toBe(20);
});

const squad = (first: number) => ({
	players: ["WR", "QB", "RB", "WR", "WR", "TE", "T", "G", "C", "G", "T"]
		.concat(["DE", "DT", "DT", "DE", "LB", "LB", "CB", "CB", "CB", "S", "S"])
		.map((pos, i) => ({
			pid: first + i,
			pos,
			jerseyNumber: String(first + i),
			name: `Man Number${first + i}`,
		})),
});

test("before the first snap the starters are named from the rosters, quarterback first", () => {
	const lineup = openingLineup(1, [squad(100), squad(200)]);
	expect(lineup).toHaveLength(22);
	expect(lineup[0]).toEqual({
		team: 1,
		num: 201,
		last: "NUMBER201",
		pos: "QB",
	});
	expect(lineup.slice(0, 11).map((p) => p.pos)).toEqual(
		"QB RB WR WR WR TE T G C G T".split(" "),
	);
	expect(new Set(lineup.slice(11).map((p) => p.team))).toEqual(new Set([0]));
	expect(new Set(lineup.map((p) => p.num)).size).toBe(22);
});
