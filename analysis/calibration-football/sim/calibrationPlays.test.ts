import { assert, describe, test } from "vitest";
import type { PlayByPlayEvent, PlayByPlayEventOutput } from "@fne/football";
import {
	extractSnaps,
	scoredPoints,
	type SnapContext,
} from "./calibrationPlays.ts";

type Event = PlayByPlayEvent<PlayByPlayEventOutput>;

const slot = (team: string) => ({
	block: 0,
	tracked: true,
	teamGame: `g:${team}`,
	team,
});
const CTX: SnapContext = { setIndex: 0, slots: [slot("a"), slot("b")] };
const NAMES = ["Player"];

const clock = (down = 1, toGo = 10, scrimmage = 25): Event => ({
	type: "clock",
	awaitingKickoff: undefined,
	awaitingAfterTouchdown: false,
	clock: 10,
	down,
	quarter: 1,
	scoreDiff: 0,
	scrimmage,
	t: 0,
	toGo,
});
const dropback = (): Event => ({
	type: "dropback",
	clock: 10,
	names: NAMES,
	t: 0,
});
const handoff = (): Event => ({
	type: "handoff",
	clock: 10,
	names: NAMES,
	t: 0,
});
const stat = (s: string, pid: number): Event => ({
	type: "stat",
	t: 0,
	pid,
	s,
	amt: 1,
});
const complete = (yds: number, airYds: number): Event => ({
	type: "passComplete",
	clock: 10,
	names: NAMES,
	totalPssTD: undefined,
	totalRecTD: undefined,
	safety: false,
	t: 0,
	td: false,
	twoPointConversionTeam: undefined,
	yds,
	airYds,
});
const incomplete = (airYds: number): Event => ({
	type: "passIncomplete",
	clock: 10,
	names: NAMES,
	t: 0,
	yds: 0,
	airYds,
});
const interception = (airYds: number): Event => ({
	type: "interception",
	clock: 10,
	names: NAMES,
	totalPssInt: undefined,
	totalDefInt: undefined,
	t: 1,
	twoPointConversionTeam: undefined,
	yds: 0,
	airYds,
});
const sack = (safety = false): Event => ({
	type: "sack",
	clock: 10,
	names: NAMES,
	totalDefSk: undefined,
	safety,
	t: 0,
	yds: -7,
});
const run = (yds: number, { td = false, safety = false } = {}): Event => ({
	type: "run",
	clock: 10,
	names: NAMES,
	totalRusTD: undefined,
	safety,
	t: 0,
	td,
	twoPointConversionTeam: undefined,
	yds,
});
const penalty = (decision: "accept" | "decline", tackOn: boolean): Event => ({
	type: "penalty",
	automaticFirstDown: false,
	clock: 10,
	decision,
	halfDistanceToGoal: false,
	names: NAMES,
	offsetStatus: undefined,
	penaltyName: "Holding",
	placeOnOne: false,
	possessionAfter: 0,
	scrimmageAfter: 25,
	spotFoul: false,
	t: 1,
	tackOn,
	yds: 10,
});
const punt = (): Event => ({
	type: "punt",
	clock: 10,
	names: NAMES,
	t: 0,
	touchback: false,
	yds: 40,
});
const puntTeam = (): Event => ({ type: "puntTeam", clock: 10, t: 0 });
const kneel = (): Event => ({
	type: "kneel",
	clock: 10,
	names: NAMES,
	t: 0,
	yds: -1,
});

const extract = (...events: Event[]) => extractSnaps(events, CTX);

describe("scoredPoints", () => {
	test("a touchdown, a safety on a sack or a run, and a return touchdown score, and a plain run or an incomplete pass does not", () => {
		const returnTouchdown: Event = {
			type: "interceptionReturn",
			clock: 10,
			names: NAMES,
			t: 1,
			td: true,
			touchback: false,
			twoPointConversionTeam: undefined,
			yds: 30,
		};
		assert.isTrue(scoredPoints([run(5, { td: true })]));
		assert.isTrue(scoredPoints([run(-3, { safety: true })]));
		assert.isTrue(scoredPoints([sack(true)]));
		assert.isTrue(scoredPoints([interception(10), returnTouchdown]));
		assert.isFalse(scoredPoints([run(5), incomplete(10), sack()]));
		assert.isFalse(scoredPoints([interception(10)]));
	});
});

describe("extractSnaps", () => {
	test("a completion records air yards separately from total yards", () => {
		const { plays } = extract(
			clock(),
			dropback(),
			stat("pss", 7),
			stat("tgt", 9),
			complete(12, 4),
		);
		assert.lengthOf(plays, 1);
		assert.include(plays[0]!, {
			kind: "pass",
			complete: true,
			yds: 12,
			intendedYds: 4,
		});
		assert.deepEqual([plays[0]!.passerId, plays[0]!.targetId], ["0:7", "0:9"]);
	});

	test("an incomplete pass and an interception keep their depth", () => {
		const { plays } = extract(
			clock(),
			dropback(),
			incomplete(18),
			clock(2, 10),
			dropback(),
			interception(25),
		);
		assert.deepEqual(
			plays.map((p) => [p.kind, p.complete, p.interception, p.intendedYds]),
			[
				["pass", false, false, 18],
				["pass", false, true, 25],
			],
		);
	});

	test("a sack, an aborted dropback and a scramble are different kinds", () => {
		const { plays } = extract(
			clock(),
			dropback(),
			sack(),
			clock(2, 17),
			dropback(),
			clock(2, 17),
			dropback(),
			run(6),
		);
		assert.deepEqual(
			plays.map((p) => p.kind),
			["sack", "aborted", "scramble"],
		);
		assert.strictEqual(plays[2]!.yds, 6);
	});

	test("a pass event without air yards is an error, not a guess", () => {
		const noAir = { ...complete(10, 5), airYds: undefined } as Event;
		assert.throws(() => extract(clock(), dropback(), noAir), /no air yards/);
	});

	test("a handoff is a designed run with its rusher", () => {
		const { plays } = extract(clock(), handoff(), stat("rus", 3), run(5));
		assert.include(plays[0]!, { kind: "run", yds: 5, rusherId: "0:3" });
	});

	test("a play nullified by an accepted penalty is counted but not kept", () => {
		const { plays, nullifiedSnaps } = extract(
			clock(),
			dropback(),
			complete(30, 20),
			penalty("accept", false),
		);
		assert.lengthOf(plays, 0);
		assert.strictEqual(nullifiedSnaps, 1);
	});

	test("declined and tack-on penalties leave the play standing", () => {
		const { plays, nullifiedSnaps } = extract(
			clock(),
			handoff(),
			run(4),
			penalty("decline", false),
			clock(2, 6),
			handoff(),
			run(3),
			penalty("accept", true),
		);
		assert.lengthOf(plays, 2);
		assert.strictEqual(nullifiedSnaps, 0);
	});

	test("a punt is a fourth down choice but not a play", () => {
		const { plays, fourthDowns } = extract(clock(4, 8, 40), punt());
		assert.lengthOf(plays, 0);
		assert.deepEqual(
			fourthDowns.map((f) => f.choice),
			["punt"],
		);
	});

	test("a punt stopped by a pre-snap penalty is neither a fourth down choice nor a scrimmage snap", () => {
		const { fourthDowns, nullifiedSnaps } = extract(
			clock(4, 8, 40),
			puntTeam(),
			penalty("accept", false),
		);
		assert.lengthOf(fourthDowns, 0);
		assert.strictEqual(nullifiedSnaps, 0);
	});

	test("going for it on fourth down records whether it converted", () => {
		const { fourthDowns } = extract(
			clock(4, 2, 60),
			handoff(),
			run(3),
			clock(4, 5, 60),
			dropback(),
			incomplete(8),
		);
		assert.deepEqual(
			fourthDowns.map((f) => [f.choice, f.converted, f.yardsToGoal]),
			[
				["go", true, 40],
				["go", false, 40],
			],
		);
	});

	test("kneels are not plays", () => {
		const { plays } = extract(clock(), kneel());
		assert.lengthOf(plays, 0);
	});

	test("player ids are stripped for untracked team slots", () => {
		const untracked = {
			...CTX,
			slots: [{ ...slot("a"), tracked: false }, slot("b")],
		} as const;
		const { plays } = extractSnaps(
			[clock(), dropback(), stat("pss", 7), complete(5, 2)],
			untracked,
		);
		assert.isUndefined(plays[0]!.passerId);
	});
});
