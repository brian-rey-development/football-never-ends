import type { DraftedPlayer } from "@fne/football";
import { copy, fill } from "../../copy.ts";
import type { StatItem } from "@fne/ui";
import { bestCareer, firstTeams, pickText } from "./model.ts";

export const bestItem = (players: readonly DraftedPlayer[]): StatItem => {
	const best = bestCareer(players);
	return {
		label: copy.draftHistory.tiles.best.label,
		tip: copy.draftHistory.tiles.best.tip,
		value: best
			? fill(copy.draftHistory.tiles.best.value, { av: best.av })
			: "–",
		note: best
			? fill(copy.draftHistory.tiles.best.note, {
					name: best.name,
					pick: pickText(best),
				})
			: copy.market.production.none,
	};
};

export const firstTeamItem = (players: readonly DraftedPlayer[]) => {
	const total = firstTeams(players);
	return total === 0
		? []
		: [
				{
					label: copy.draftHistory.tiles.firstTeam.label,
					value: total,
					note: copy.draftHistory.tiles.firstTeam.note,
				},
			];
};
