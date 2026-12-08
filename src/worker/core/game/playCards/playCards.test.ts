import { ALL_DCALLS, ALL_PLAYS } from "@fne/field";
import { expect, test } from "vitest";
import { defenseCards, offenseCards } from "./index.ts";

const cards = offenseCards("westCoast");
const byId = (id: string) => cards.find((c) => c.id === id)!;

test("the offense is offered real plays of its book, every one with eleven men", () => {
	expect(cards.length).toBeGreaterThan(12);
	for (const card of cards) {
		const play = ALL_PLAYS.find((p) => p.id === card.id)!;
		expect(card.playType).toBe(play.kind);
		expect(card.art.own).toHaveLength(11);
	}
});

test("a run draws the ball carrier's path and a pass its routes", () => {
	expect(byId("iz").group).toBe("run");
	expect(byId("iz").art.lines.map((l) => l.role)).toEqual(["run"]);
	const pass = cards.find((c) => c.group === "deep")!;
	expect(
		pass.art.lines.filter((l) => l.role === "route").length,
	).toBeGreaterThanOrEqual(2);
});

test("the defense is offered every call, with its rushers and what it covers", () => {
	const calls = defenseCards();
	expect(calls.map((c) => c.id)).toEqual(ALL_DCALLS.map((c) => c.id));
	const zone = calls.find((c) => c.id === "c3")!;
	expect([zone.group, zone.rushers, zone.art.zones.length > 3]).toEqual([
		"zone",
		4,
		true,
	]);
	const man = calls.find((c) => c.id === "c1")!;
	expect(man.art.lines.filter((l) => l.role === "man").length).toBeGreaterThan(
		3,
	);
	for (const call of calls.filter((c) => c.group === "blitz")) {
		expect(call.rushers).toBeGreaterThan(4);
	}
});
