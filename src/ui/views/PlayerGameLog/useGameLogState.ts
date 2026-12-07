import { useViewState } from "@fne/ui";
import { statGroups, type GameLogView } from "./model.ts";

export const useGameLogState = (view: GameLogView) => {
	const groups = statGroups(view.stats, view.superCols);
	const [chosen, setChosen] = useViewState("family", groups[0]?.name ?? "");
	const group = groups.find((g) => g.name === chosen) ?? groups[0];
	return { groups, group, setChosen };
};
