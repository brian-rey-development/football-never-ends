import { helpers } from "../../util/helpers.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import useRememberedGraphParams from "../../hooks/useRememberedGraphParams.ts";
import type { Axis } from "../PlayerGraphs/AxisRow.tsx";

export type TeamAxis = {
	season: number;
	statType: string;
	playoffs: string;
	stat: string;
};

type Graph = { x: TeamAxis; y: TeamAxis };

const BARE_PATH = "/team_graphs";

const urlOf = ({ x, y }: Graph) =>
	helpers.leagueUrl([
		"team_graphs",
		x.season,
		x.statType,
		x.playoffs,
		x.stat,
		y.season,
		y.statType,
		y.playoffs,
		y.stat,
	]);

// The graph lives in the URL, so every change navigates, and the axes except the season are remembered for the next visit to the bare page
export const useTeamGraphsState = (graph: Graph) => {
	const go = (next: Graph) => realtimeUpdate([], urlOf(next), undefined, true);
	useRememberedGraphParams({
		page: "teamGraphs",
		current: {
			statTypeX: graph.x.statType,
			statTypeY: graph.y.statType,
			playoffsX: graph.x.playoffs,
			playoffsY: graph.y.playoffs,
			statX: graph.x.stat,
			statY: graph.y.stat,
		},
		isBareUrl: location.pathname.endsWith(BARE_PATH),
		updateUrl: () => go(graph),
	});
	return {
		changeAxis: (axis: Axis, patch: Partial<TeamAxis>) =>
			go({ ...graph, [axis]: { ...graph[axis], ...patch } }),
		swap: () => go({ x: graph.y, y: graph.x }),
	};
};
