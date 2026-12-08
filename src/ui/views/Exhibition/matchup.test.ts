import { expect, test } from "vitest";
import type { Player } from "../../../common/types/player.ts";
import { modeOf, playersToWatch, unitRatings, withMode } from "./matchup.ts";
import type { EngineChoice } from "./types.ts";

const man = (pid: number, pos: string, ovr: number, hurt = 0) =>
	({
		pid,
		ratings: [{ pos, ovr }],
		injury: { gamesRemaining: hurt },
	}) as unknown as Player;

const roster = [
	man(1, "QB", 80),
	man(2, "QB", 50),
	man(3, "RB", 70),
	man(4, "WR", 90, 3),
	man(5, "WR", 60),
	man(6, "TE", 64),
	man(7, "LB", 75),
	man(8, "CB", 71),
];

const unit = (healed: boolean, id: string) =>
	unitRatings(roster, healed).find((u) => u.id === id)!.ovr;

test("a unit is rated by the men who would start, not the whole room", () => {
	expect(unit(false, "quarterback")).toBe(80);
});

test("an injured man only counts when injuries are healed", () => {
	expect(unit(false, "receivers")).toBe(62);
	expect(unit(true, "receivers")).toBe(71);
});

test("a unit nobody plays has no rating", () => {
	expect(unit(false, "kicking")).toBeUndefined();
});

test("the men to watch are the passer, the best weapon and the best defender", () => {
	expect(playersToWatch(roster, false).map((p) => p.pid)).toEqual([1, 3, 7]);
	expect(playersToWatch(roster, true).map((p) => p.pid)).toEqual([1, 4, 7]);
});

const engine: EngineChoice = {
	kind: "sampled",
	playbooks: ["proStyle", "proStyle"],
};

test("the three ways to play map onto the engine settings", () => {
	expect(modeOf(engine)).toBe("sim");
	expect(modeOf(withMode(engine, "watch"))).toBe("watch");
	const coached = withMode(engine, "coach");
	expect(modeOf(coached)).toBe("coach");
	expect(coached.calls).toEqual({ team: 0, side: "both" });
});

test("going back to coaching keeps the side that was chosen", () => {
	const defense: EngineChoice = {
		...engine,
		kind: "field",
		calls: { team: 1, side: "defense" },
	};
	const back = withMode(withMode(defense, "sim"), "coach");
	expect(back.calls).toEqual({ team: 1, side: "defense" });
});
