import { expect, test } from "vitest";
import type { PlayCard, SheetPoint } from "../../../common/liveCall.ts";
import { cardsOn, firstTab, tabsOf } from "./sheetCards.ts";

const art = { own: [], other: [], blockers: [], lines: [], zones: [] };
const card = (id: string, over: Partial<PlayCard>): PlayCard => ({
	id,
	name: id,
	group: "run",
	playType: "run",
	formation: "Singleback",
	art,
	...over,
});

const offense: SheetPoint = {
	session: 1,
	side: "offense",
	o: 0,
	down: 3,
	toGo: 12,
	scrimmage: 40,
	try: false,
	options: ["run", "pass"],
	suggested: "pass",
	cards: [
		card("iz", {}),
		card("posts", { group: "deep", playType: "pass", playAction: true }),
	],
};

test("a long third down opens on the deep passes, and a card calls its own play", () => {
	expect(tabsOf(offense)).toEqual(["run", "deep"]);
	expect(firstTab(offense)).toBe("deep");
	const [posts] = cardsOn(offense, "deep");
	expect(posts!.note).toBe("Play action, Singleback");
	expect(posts!.call).toEqual({
		kind: "play",
		playType: "pass",
		play: "posts",
	});
});

test("fourth down adds the kicks as their own tab", () => {
	const fourth = { ...offense, options: ["run", "pass", "punt"] };
	expect(tabsOf(fourth)).toContain("special");
	expect(cardsOn(fourth, "special").map((c) => c.call)).toEqual([
		{ kind: "play", playType: "punt" },
	]);
});

test("a try offers only the kick and the scrimmage plays that go for two", () => {
	const tried = {
		...offense,
		try: true,
		toGo: 2,
		options: ["extraPoint", "twoPointConversion"],
		suggested: "extraPoint",
	};
	expect(tabsOf(tried)).toEqual(["special"]);
});

test("the defense calls a coverage by its card", () => {
	const point: SheetPoint = {
		...offense,
		side: "defense",
		options: [],
		suggested: undefined,
		cards: [card("c3", { group: "zone", playType: undefined, rushers: 4 })],
	};
	expect(tabsOf(point)).toEqual(["zone"]);
	expect(cardsOn(point, "zone")[0]!).toMatchObject({
		note: "4 rushers",
		call: { kind: "defense", coverage: "c3" },
	});
});

test("fourth down opens on the kicks when the coordinator wants one", () => {
	const fourth = {
		...offense,
		down: 4,
		options: ["run", "pass", "punt"],
		suggested: "punt",
	};
	expect(firstTab(fourth)).toBe("special");
});
