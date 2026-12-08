import { expect, test } from "vitest";
import type { Play } from "../../util/matchCenter/index.ts";
import { TRACK_FRAME_VALUES } from "../../../common/fieldTrack.ts";
import { boardPlay, LINE_UP_MS, snapMs } from "./fieldGame.ts";

const shown = { t: 0, down: 1, toGo: 10, scrimmage: 46, clock: 800 } as Play;
const next = { o: 1 as const, down: 1, toGo: 20, scrimmage: 40, try: false };

test("the board shows the snap about to be called", () => {
	expect(boardPlay(shown, next)).toEqual({
		...shown,
		kind: "other",
		t: 1,
		toGo: 20,
		scrimmage: 40,
	});
});

test("a finished kickoff does not label the snap that follows it", () => {
	const kickoff = { ...shown, kind: "kickoff" } as Play;
	expect(boardPlay(kickoff, next)!.kind).toBe("other");
});

test("with nothing to call, or before a try, it keeps the play on screen", () => {
	expect(boardPlay(shown, undefined)).toBe(shown);
	expect(boardPlay(shown, { ...next, try: true })).toBe(shown);
});

test("a snap is given time to line up before it is played", () => {
	const frames = new Int16Array(30 * TRACK_FRAME_VALUES);
	const track = { offense: [], defense: [], frames, poses: new Int16Array() };
	expect(snapMs(track)).toBe(LINE_UP_MS + 1000);
});
