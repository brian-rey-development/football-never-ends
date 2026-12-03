import { copy } from "../../copy.ts";
import type { View } from "@fne/contract";

export type GameLogView = View<"playerGameLog">;
export type LoggedGame = GameLogView["gameLog"][number];
export type StatGroup = { name: string; stats: string[] };

// The first super column spans the fixed game columns and has no title, every later one names a stat family

export const statGroups = (
	stats: readonly string[],
	superCols: GameLogView["superCols"],
): StatGroup[] => {
	if (!superCols) {
		return stats.length > 0
			? [{ name: copy.terms.stats.label, stats: [...stats] }]
			: [];
	}
	let start = 0;
	return superCols
		.filter((col) => col.title !== "")
		.map((col) => {
			const group = {
				name: col.title,
				stats: stats.slice(start, start + col.colspan),
			};
			start += col.colspan;
			return group;
		})
		.filter((group) => group.stats.length > 0);
};

export const outcomeOf = (game: Pick<LoggedGame, "result">) =>
	game.result.charAt(0);
