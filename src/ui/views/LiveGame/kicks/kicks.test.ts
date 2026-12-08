import { describe, expect, test } from "vitest";
import {
	trackFrame,
	trackLength,
	trackPose,
	TRACK_HZ,
	type FieldTrack,
} from "../../../../common/fieldTrack.ts";
import { kickAt, type Kick } from "./kick.ts";
import { kickMotion } from "./motion.ts";
import { kickMen } from "./men.ts";

const clock = { type: "clock", scrimmage: 85 };
const extraPoint = (made: boolean) => [
	clock,
	{ type: "extraPointAttempt", names: ["Kit Foot"], yds: 33 },
	{ type: "extraPoint", made, names: ["Kit Foot"], yds: 33 },
];

const punt = (extra: { type: string }[] = [], touchback = false) => [
	{ type: "clock", scrimmage: 30 },
	{ type: "puntTeam" },
	{ type: "punt", names: ["Pat Boot"], touchback, yds: touchback ? 70 : 45 },
	...extra,
];
const back = { type: "puntReturn", names: ["Ret Man"], td: false, yds: 12 };

const read = (events: { type: string }[]) => kickAt(events, 1)!.kick;

const track = (kick: Kick): FieldTrack => ({
	offense: [],
	defense: [],
	...kickMotion(kick),
});

const frames = (t: FieldTrack) =>
	Array.from({ length: trackLength(t) }, (_, i) => ({
		...trackFrame(t, i),
		pose: trackPose(t, i),
	}));

describe("which plays are kicks", () => {
	test("a run is not, and neither is a kick that was called back", () => {
		expect(kickAt([clock, { type: "run" }], 2)).toBeUndefined();
		const flagged = [clock, { type: "fieldGoalAttempt" }, { type: "penalty" }];
		expect(kickAt(flagged, 2)).toBeUndefined();
	});

	test("a kick is found from its snap, before its result is shown", () => {
		const found = kickAt(extraPoint(true), 1)!;
		expect(found.start).toBe(0);
		expect(found.kick).toMatchObject({ type: "place", made: true });
	});
});

const atPosts = (kick: Kick) =>
	frames(track(kick)).find((f) => f.ball[0]! >= 60)!.ball;

test("a good kick goes between the uprights above the bar", () => {
	const [, y, z] = atPosts(read(extraPoint(true)));
	expect(Math.abs(z!)).toBeLessThan(3);
	expect(y).toBeGreaterThan(3.4);
});

test("a missed kick goes wide of them", () => {
	const [, , z] = atPosts(read(extraPoint(false)));
	expect(Math.abs(z!)).toBeGreaterThan(3.4);
});

test("a punt comes down where it was kicked to and is brought back", () => {
	const all = frames(track(read(punt([back]))));
	const caught = all.find((f) => f.carrier === 11)!;
	// 20 yards behind midfield plus 45
	expect(caught.ball[0]).toBeCloseTo(25, 0);
	const end = all.at(-1)!;
	expect(end.players[11]![0]).toBeCloseTo(13, 0);
	expect(end.pose.players[11]!.down).toBe(true);
});

test("a touchback ends in the end zone with nobody carrying it", () => {
	const end = frames(track(read(punt([], true)))).at(-1)!;
	expect(end.ball[0]).toBeGreaterThan(50);
	expect(end.carrier).toBe(-1);
});

test("a kickoff taken the distance reaches the other goal line", () => {
	const events = [
		{ type: "clock", scrimmage: 35 },
		{ type: "kickoff", names: ["Kit Foot"], touchback: false, yds: 62 },
		{ type: "kickoffReturn", names: ["Ret Man"], td: true, yds: 97 },
	];
	const end = frames(track(read(events))).at(-1)!;
	expect(end.players[end.carrier]![0]).toBeLessThanOrEqual(-50);
});

test("nobody on any kick moves faster than a man can run", () => {
	for (const events of [extraPoint(true), punt([back]), punt([], true)]) {
		const all = frames(track(read(events)));
		for (let i = 1; i < all.length; i += 1) {
			all[i]!.players.forEach(([x, z], n) => {
				const [x0, z0] = all[i - 1]!.players[n]!;
				const speed = Math.hypot(x - x0, z - z0) * TRACK_HZ;
				expect(speed).toBeLessThan(11);
			});
		}
	}
});

test("the named kicker and returner are the ones on the field", () => {
	const roster = (base: number, name: string) => ({
		players: Array.from({ length: 30 }, (_, i) => ({
			pid: base + i,
			pos: i % 2 ? "WR" : "LB",
			name: i === 29 ? name : `Man ${i}`,
		})),
	});
	const teams = [roster(100, "Ret Man"), roster(200, "Pat Boot")] as const;
	const men = kickMen(read(punt([back])), teams, 1);
	expect(men.offense[0]).toBe(229);
	expect(men.defense[0]).toBe(129);
	expect(new Set([...men.offense, ...men.defense]).size).toBe(22);
});
