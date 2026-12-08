import type { GameState, TeamIndex } from "../types.ts";
import { HL, ORD } from "./constants.ts";

function ydLabel(g: GameState, x: number): string {
	const y = Math.round(50 - Math.abs(x));
	if (y >= 50) {
		return "50";
	}
	const t = g.dir[0] * x < 0 ? 0 : 1;
	return g.teams[t].abbr + " " + Math.max(1, y);
}

export function banner(g: GameState, text: string, team: TeamIndex): void {
	g.events.push({ type: "banner", text, team });
}

export function sitText(g: GameState): string {
	const d = g.dir[g.poss]!,
		toGo = (g.ltg - g.spot) * d,
		goal = Math.abs(g.ltg) >= HL - 0.01;
	return (
		ORD[g.down]! +
		" & " +
		(goal ? "goal" : toGo < 0.7 ? "inches" : Math.max(1, Math.round(toGo))) +
		" at " +
		ydLabel(g, g.spot)
	);
}
