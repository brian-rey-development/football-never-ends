import { assert, describe, test } from "vitest";
import { LiveGamePlayback } from "./LiveGamePlayback.tsx";

describe("LiveGamePlayback penalty yards", () => {
	const team = (abbrev: string) => ({
		abbrev,
		players: [],
		pts: 0,
		ptsQtrs: [],
		timeouts: 3,
	});

	// Feed every event through, the way the live game view does
	const run = (events: any[]) => {
		const boxScore = {
			quarter: "",
			quarterShort: "",
			numPeriods: 4,
			possession: undefined,
			teams: [team("AAA"), team("BBB")] as any,
			time: "",
			scoringSummary: [],
		};
		const playback = new LiveGamePlayback(boxScore, events);
		while (!playback.done) {
			playback.next();
		}
		return playback.sportState;
	};

	const clock = (scrimmage: number) => ({
		type: "clock",
		awaitingKickoff: undefined,
		awaitingAfterTouchdown: false,
		clock: 10,
		down: 1,
		scrimmage,
		t: 0,
		toGo: 10,
	});
	const penalty = (fields: Record<string, unknown>) => ({
		type: "penalty",
		clock: 10,
		automaticFirstDown: false,
		halfDistanceToGoal: false,
		names: [],
		offsetStatus: undefined,
		placeOnOne: false,
		possessionAfter: 0,
		spotFoul: false,
		tackOn: false,
		...fields,
	});
	const handoffAndRun = (yds: number) => [
		{ type: "handoff", clock: 10, t: 0, names: ["QB", "RB"] },
		{
			type: "run",
			clock: 10,
			t: 0,
			names: ["RB"],
			yds,
			td: false,
			safety: false,
		},
	];

	test("a face mask added on after a 12-yard run", () => {
		const state = run([
			clock(30),
			...handoffAndRun(12),
			{ type: "flag", clock: 10 },
			penalty({
				decision: "accept",
				tackOn: true,
				scrimmageAfter: 57,
				penaltyName: "Face mask",
				t: 1,
				yds: 15,
			}),
			// Next snap: the play's yards are finalized from the new spot
			clock(57),
		]);
		const play = state.plays.at(-2)!;
		assert.strictEqual(play.yards, 27);
		assert.strictEqual(play.penaltyYards, 15);
	});

	test("holding wipes out a 20-yard completion", () => {
		const state = run([
			clock(30),
			{ type: "dropback", clock: 10, t: 0, names: ["QB"] },
			{
				type: "passComplete",
				clock: 10,
				t: 0,
				names: ["QB", "WR"],
				yds: 20,
				td: false,
				safety: false,
			},
			{ type: "flag", clock: 10 },
			penalty({
				decision: "accept",
				scrimmageAfter: 20,
				penaltyName: "Holding",
				t: 0,
				yds: 10,
			}),
		]);
		const play = state.plays.at(-1)!;
		assert.strictEqual(play.yards, -10);
		assert.strictEqual(play.penaltyYards, -10);
	});

	test("a declined flag leaves the play alone", () => {
		const state = run([
			clock(30),
			...handoffAndRun(12),
			{ type: "flag", clock: 10 },
			penalty({
				decision: "decline",
				scrimmageAfter: 35,
				penaltyName: "Offside",
				t: 1,
				yds: 5,
			}),
		]);
		const play = state.plays.at(-1)!;
		assert.strictEqual(play.yards, 12);
		assert.strictEqual(play.penaltyYards, 0);
	});

	test("a false start before the snap", () => {
		const state = run([
			clock(30),
			{ type: "flag", clock: 10 },
			penalty({
				decision: "accept",
				scrimmageAfter: 25,
				penaltyName: "False start",
				t: 0,
				yds: 5,
			}),
		]);
		const play = state.plays.at(-1)!;
		assert.strictEqual(play.yards, -5);
		assert.strictEqual(play.penaltyYards, -5);
	});
});

describe("LiveGamePlayback of a game still being played", () => {
	const boxScore = () => ({
		quarter: "",
		quarterShort: "",
		numPeriods: 4,
		possession: undefined,
		teams: [
			{ abbrev: "AAA", players: [], pts: 0, ptsQtrs: [], timeouts: 3 },
			{ abbrev: "BBB", players: [], pts: 0, ptsQtrs: [], timeouts: 3 },
		] as any,
		time: "9:00",
		scoringSummary: [],
		gameOver: false,
	});

	test("waits for more events instead of ending the game", () => {
		const events: any[] = [{ type: "init" }];
		const playback = new LiveGamePlayback(boxScore(), events);
		playback.open = true;
		playback.next();
		assert.strictEqual(playback.boxScore.gameOver, false);
		assert.strictEqual(playback.boxScore.time, "9:00");
		events.push({ type: "init" });
		assert.strictEqual(playback.done, false);
		playback.open = false;
		playback.next();
		assert.strictEqual(playback.boxScore.gameOver, true);
	});
});
