import { expect, test } from "vitest";
import type { Play } from "../../util/matchCenter/index.ts";
import { keptBy, tagsOfPlay } from "./feedTags.ts";

const play = (over: Partial<Play> = {}): Play =>
	({
		t: 0,
		kind: "run",
		down: 1,
		toGo: 10,
		yards: 3,
		firstDown: false,
		touchdown: false,
		turnover: false,
		points: [0, 0],
		...over,
	}) as Play;

const labels = (over: Partial<Play>) => tagsOfPlay(play(over)).map((t) => t.id);

test("an ordinary carry has nothing to flag", () => {
	expect(labels({})).toEqual([]);
});

test("a gain past the sticks is a first down, and a long one is also a big play", () => {
	expect(labels({ firstDown: true, yards: 12 })).toEqual(["big", "firstDown"]);
});

test("a touchdown does not also read as a first down", () => {
	expect(labels({ touchdown: true, firstDown: true, yards: 4 })).toEqual([
		"touchdown",
	]);
});

test("a pick and a lost fumble are told apart", () => {
	const pass = { complete: false, intercepted: true } as Play["pass"];
	expect(labels({ kind: "pass", turnover: true, pass })).toEqual([
		"interception",
	]);
	expect(labels({ turnover: true })).toEqual(["fumble"]);
});

test("going for it on fourth down is worth saying", () => {
	expect(labels({ down: 4, toGo: 1, firstDown: true })).toEqual([
		"fourthDown",
		"firstDown",
	]);
});

test("the filters keep scores, then everything that swung the game", () => {
	const scored = play({ touchdown: true, points: [6, 0] });
	const sack = play({ kind: "sack", yards: -7 });
	const plain = play();
	const all = [scored, sack, plain];
	expect(all.filter((p) => keptBy(p, "all"))).toHaveLength(3);
	expect(all.filter((p) => keptBy(p, "scoring"))).toEqual([scored]);
	expect(all.filter((p) => keptBy(p, "key"))).toEqual([scored, sack]);
});
