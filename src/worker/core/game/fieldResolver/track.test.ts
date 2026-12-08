import { resolveSnap, type SnapSetup } from "@fne/field";
import { expect, test } from "vitest";
import {
	BALL_VALUES,
	frameAtMs,
	trackFrame,
	trackIndexAt,
	trackLength,
	trackMs,
	trackPose,
} from "../../../../common/fieldTrack.ts";
import { toTrack } from "./track.ts";

const PLAYERS = 22;

const player = (id: number) => ({
	id,
	num: id % 100,
	name: `P${id}`,
	pos: "WR" as const,
	spd: 9,
	thr: 0.76,
	hands: 0.76,
	elu: 0.76,
	blk: 0.76,
	shed: 0.76,
	tkl: 0.76,
	cov: 0.76,
	kick: 0.76,
});

const side = (from: number) =>
	Array.from({ length: 11 }, (_, i) => player(from + i));

const setup: SnapSetup = {
	offense: side(1),
	defense: side(101),
	play: "iz",
	coverage: "c3",
	mirror: 1,
	yardLine: 30,
	toGo: 10,
	down: 1,
	seed: 5,
};

test("a track keeps every second frame within a hundredth of a yard", () => {
	const outcome = resolveSnap(setup);
	const track = toTrack(outcome, setup);
	expect(track.offense).toEqual(setup.offense.map((p) => p.id));
	expect(trackLength(track)).toBe(
		Math.ceil((outcome.frames.length + outcome.aftermath.length) / 2),
	);
	const recorded = outcome.frames[4]!;
	const { players, ball, carrier } = trackFrame(track, 2);
	expect(players).toHaveLength(PLAYERS);
	players.forEach(([x, z], i) => {
		expect(x).toBeCloseTo(recorded.f[i * 7]!, 1);
		expect(z).toBeCloseTo(recorded.f[i * 7 + 1]!, 1);
	});
	expect(ball).toHaveLength(BALL_VALUES);
	expect(carrier).toBe(recorded.c);
});

test("a track plays on after the whistle to the end of the aftermath", () => {
	const outcome = resolveSnap(setup);
	const track = toTrack(outcome, setup);
	const seconds = (outcome.frames.length + outcome.aftermath.length) / 60;
	expect(trackMs(track) / 1000).toBeCloseTo(seconds, 1);
	const last = trackFrame(track, trackLength(track) - 1);
	expect(last.players[0]![0]).toBeCloseTo(outcome.aftermath.at(-1)!.f[0]!, 1);
});

test("finds the track of the play on screen from its snap onwards", () => {
	const events = [
		{ type: "kickoff" },
		{ type: "clock" },
		{ type: "handoff" },
		{ type: "run" },
		{ type: "clock" },
		{ type: "penalty" },
		{ type: "clock" },
		{ type: "dropback" },
		{ type: "sack" },
	];
	expect(trackIndexAt(events, 1)).toBeUndefined();
	expect(trackIndexAt(events, 3)).toBe(0);
	expect(trackIndexAt(events, 4)).toBe(0);
	expect(trackIndexAt(events, 6)).toBeUndefined();
	expect(trackIndexAt(events, 8)).toBe(1);
});

test("holds the first and last frames outside the snap's own time", () => {
	expect(frameAtMs(-4, 90)).toBe(0);
	expect(frameAtMs(1000, 90)).toBe(30);
	expect(frameAtMs(60_000, 90)).toBe(89);
});

test("a track keeps what a 3D player needs to act out the frame", () => {
	const outcome = resolveSnap({ ...setup, play: "slants" });
	const track = toTrack(outcome, setup);
	const at = Math.floor(trackLength(track) / 2);
	const recorded = outcome.frames[at * 2]!;
	const pose = trackPose(track, at);
	const player = 4;
	expect(pose.players[player]!.anim).toBe(recorded.a[player]);
	expect(pose.players[player]!.down).toBe(recorded.f[player * 7 + 6]! > 0);
	expect(pose.players[player]!.animT).toBeCloseTo(
		recorded.f[player * 7 + 5]!,
		2,
	);
	expect(Math.cos(pose.players[player]!.face)).toBeCloseTo(
		Math.cos(recorded.f[player * 7 + 2]!),
		2,
	);
	expect(pose.ball).toBe(recorded.s);
	expect(pose.land === undefined).toBe(recorded.land === null);
	const inAir = outcome.frames.findIndex((f, i) => i % 2 === 0 && f.land);
	const [x, z] = outcome.frames[inAir]!.land!;
	expect(trackPose(track, inAir / 2).land!.x).toBeCloseTo(x, 1);
	expect(trackPose(track, inAir / 2).land!.z).toBeCloseTo(z, 1);
});

test("a snap of seven seconds and its aftermath stay within their share of a 9 MB game", () => {
	const track = toTrack(resolveSnap(setup), setup);
	const perFrame =
		(track.frames.byteLength + track.poses.byteLength) / trackLength(track);
	const framesInGame = 130 * 9.2 * 30;
	expect(perFrame * framesInGame).toBeLessThan(9 * 1024 * 1024);
});
