import { EmptyState, Panel, Stack } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { GraphPage } from "../PlayerGraphs/GraphPage.tsx";
import { StatGraph } from "../PlayerGraphs/ScatterPlot.tsx";
import {
	getFormattedStat,
	getStatsWithLabels,
	isRankStat,
	plottedTeams,
	type ViewProps,
} from "./model.ts";
import { PickStat } from "./PickStat.tsx";
import { useTeamGraphsState, type TeamAxis } from "./useTeamGraphsState.ts";

type Team = ViewProps["teamsX"][number];

type PlotProps = {
	teams: [Team[], Team[]];
	stat: [string, string];
	statType: [string, string];
};

const PlotChart = ({
	plot,
	titles,
	descs,
}: {
	plot: PlotProps;
	titles: [string, string];
	descs: [string | undefined, string | undefined];
}) => {
	const { userTid } = useLocal(["userTid"]);
	const data = plottedTeams(plot);
	const { stat, statType } = plot;
	if (data.length === 0) {
		return <EmptyState>{copy.teamGraphs.empty}</EmptyState>;
	}
	return (
		<StatGraph<Team>
			data={data}
			descShort={titles}
			descLong={descs}
			getImageUrl={(t) => t.seasonAttrs.imgURLSmall ?? t.seasonAttrs.imgURL}
			getKey={(t) => t.tid}
			getLink={(t) =>
				helpers.leagueUrl([
					"roster",
					`${t.abbrev}_${t.tid}`,
					t.seasonAttrs.season,
				])
			}
			getTooltipTitle={(t) => `${t.seasonAttrs.region} ${t.seasonAttrs.name}`}
			renderTooltip={(value, _team, i) => (
				<div key={i}>
					{getFormattedStat(value, stat[i]!, statType[i]!)} {titles[i]}
				</div>
			)}
			isSubject={(row) => row.tid === userTid}
			reverseAxis={[
				isRankStat(stat[0], statType[0]),
				isRankStat(stat[1], statType[1]),
			]}
			stat={stat}
			statType={statType}
			keyLabels={copy.teamGraphs.key}
		/>
	);
};

const Plot = (plot: PlotProps) => {
	const [x, y] = [
		getStatsWithLabels([plot.stat[0]], plot.statType[0], true)[0]!,
		getStatsWithLabels([plot.stat[1]], plot.statType[1], true)[0]!,
	];
	return (
		<Panel title={fill(copy.teamGraphs.plotTitle, { y: y.title, x: x.title })}>
			<PlotChart
				plot={plot}
				titles={[x.title, y.title]}
				descs={[x.desc, y.desc]}
			/>
		</Panel>
	);
};

const axisOf = (props: ViewProps, axis: "X" | "Y"): TeamAxis => ({
	season: props[`season${axis}`],
	statType: props[`statType${axis}`],
	playoffs: props[`playoffs${axis}`],
	stat: props[`stat${axis}`],
});

const TeamGraphs = (props: ViewProps) => {
	const graph = { x: axisOf(props, "X"), y: axisOf(props, "Y") };
	const state = useTeamGraphsState(graph);
	const seasons: [number, number] = [props.seasonX, props.seasonY];
	return (
		<GraphPage
			title={copy.teamGraphs.title}
			onSwap={state.swap}
			controls={
				<Stack>
					<PickStat
						axis="x"
						seasons={seasons}
						stats={props.statsX}
						state={graph.x}
						change={state.changeAxis}
					/>
					<PickStat
						axis="y"
						seasons={seasons}
						stats={props.statsY}
						state={graph.y}
						change={state.changeAxis}
					/>
				</Stack>
			}
		>
			<Plot
				teams={[props.teamsX, props.teamsY]}
				stat={[props.statX, props.statY]}
				statType={[props.statTypeX, props.statTypeY]}
			/>
		</GraphPage>
	);
};

export default TeamGraphs;
