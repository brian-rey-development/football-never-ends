import { expect, test } from "vitest";
import { trackLength } from "../../../common/fieldTrack.ts";
import { liveSnapAt, snapStarted } from "./fieldGame.ts";

const events = [
	{ type: "clock", t: 1, scrimmage: 85 },
	{ type: "extraPointAttempt", names: ["Man 0"] },
	{ type: "extraPoint", names: ["Man 0"], made: true },
	{ type: "clock", t: 1, scrimmage: 35 },
	{ type: "timeout" },
];

const team = (base: number) => ({
	players: Array.from({ length: 30 }, (_, i) => ({
		pid: base + i,
		pos: "LB",
		name: `Man ${i}`,
		jerseyNumber: i,
	})),
});

const field = { tracks: [], paused: false, pace: 1 };

test("a kick plays like a snap, under its own number", () => {
	const live = liveSnapAt(field, events, 1, [team(0), team(100)])!;
	expect(live.index).toBeLessThan(0);
	expect(live.kick).toBe("place");
	expect(live.track.offense).toContain(100);
	expect(trackLength(live.track)).toBeGreaterThan(30);
});

test("the same kick is the same track from one draw to the next", () => {
	const teams = [team(0), team(100)];
	const first = liveSnapAt(field, events, 1, teams)!.track;
	expect(liveSnapAt(field, events, 3, teams)!.track).toBe(first);
});

test("the playback waits for a kick once, when it gets to it", () => {
	const reached = snapStarted([], events, { before: 0, after: 1 });
	expect(trackLength(reached!)).toBeGreaterThan(30);
	expect(snapStarted([], events, { before: 1, after: 3 })).toBeUndefined();
	expect(snapStarted([], events, { before: 3, after: 4 })).toBeUndefined();
});

test("a game not played on the field has no kicks to draw", () => {
	expect(
		liveSnapAt(undefined, events, 1, [team(0), team(100)]),
	).toBeUndefined();
});
