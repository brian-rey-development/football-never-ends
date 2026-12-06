import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import useRememberedGraphParams from "../../hooks/useRememberedGraphParams.ts";
import type { Axis } from "./AxisRow.tsx";

export type PlayerAxis = {
	season: number | "career";
	statType: string;
	playoffs: string;
	stat: string;
};

type Graph = { x: PlayerAxis; y: PlayerAxis; minGames: string };

const BARE_PATH = "/player_graphs";

const urlOf = ({ x, y, minGames }: Graph) =>
	helpers.leagueUrl([
		"player_graphs",
		x.season,
		x.statType,
		x.playoffs,
		x.stat,
		y.season,
		y.statType,
		y.playoffs,
		y.stat,
		`${minGames}g`,
	]);

// The graph lives in the URL, so every change navigates, and the axes except the season are remembered for the next visit to the bare page
export const usePlayerGraphsState = (graph: Graph) => {
	const go = (next: Graph) => realtimeUpdate([], urlOf(next), undefined, true);
	useRememberedGraphParams({
		page: "playerGraphs",
		current: {
			statTypeX: graph.x.statType,
			statTypeY: graph.y.statType,
			playoffsX: graph.x.playoffs,
			playoffsY: graph.y.playoffs,
			statX: graph.x.stat,
			statY: graph.y.stat,
			minGames: graph.minGames,
		},
		isBareUrl: location.pathname.endsWith(BARE_PATH),
		updateUrl: () => go(graph),
	});
	return {
		changeAxis: (axis: Axis, patch: Partial<PlayerAxis>) =>
			go({ ...graph, [axis]: { ...graph[axis], ...patch } }),
		setMinGames: (minGames: string) => go({ ...graph, minGames }),
		swap: () => go({ ...graph, x: graph.y, y: graph.x }),
	};
};
