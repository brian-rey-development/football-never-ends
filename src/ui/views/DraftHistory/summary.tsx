import type { DraftedPlayer } from "@fne/football";
import { copy, fill } from "../../copy.ts";
import type { DetailPair } from "@fne/ui";
import { playerUrl } from "../../util/links.ts";
import { bestCareer, firstTeams, pickText } from "./model.ts";

export const bestPair = (players: readonly DraftedPlayer[]): DetailPair => {
	const best = bestCareer(players);
	return {
		label: copy.draftHistory.tiles.best.label,
		tip: copy.draftHistory.tiles.best.tip,
		value: best ? (
			<>
				{fill(copy.draftHistory.tiles.best.value, { av: best.av })},{" "}
				<a href={playerUrl(best.pid)}>{best.name}</a> ({pickText(best)})
			</>
		) : (
			"–"
		),
	};
};

export const firstTeamPairs = (
	players: readonly DraftedPlayer[],
): DetailPair[] => {
	const total = firstTeams(players);
	return total === 0
		? []
		: [{ label: copy.draftHistory.tiles.firstTeam.label, value: total }];
};
