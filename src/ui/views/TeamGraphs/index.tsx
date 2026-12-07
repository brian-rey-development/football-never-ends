import { AnalyticsLayout, EmptyState, Panel, type Column } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import {
	plottedColumns,
	plottedRows,
	plottedSort,
	type PlotAxis,
	type PlottedRow,
} from "../../components/leagueTable/plotted.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { GraphControls } from "../PlayerGraphs/GraphControls.tsx";
import { StatGraph } from "../PlayerGraphs/ScatterPlot.tsx";
import {
	getFormattedStat,
	isRankStat,
	plotAxis,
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

type Plotted = PlottedRow<Team>[];
type Axes = readonly [PlotAxis<Team>, PlotAxis<Team>];
type Charted = { plot: PlotProps; data: Plotted; axes: Axes };

const teamName = (t: Team) => `${t.seasonAttrs.region} ${t.seasonAttrs.name}`;

const PlotChart = ({ plot, data, axes: [x, y] }: Charted) => {
	const { userTid } = useLocal(["userTid"]);
	const { stat, statType } = plot;
	const titles: [string, string] = [x.title, y.title];
	return (
		<StatGraph<Team>
			data={data}
			descShort={titles}
			descLong={[x.desc, y.desc]}
			getImageUrl={(t) => t.seasonAttrs.imgURLSmall ?? t.seasonAttrs.imgURL}
			getKey={(t) => t.tid}
			getLink={(t) =>
				helpers.leagueUrl([
					"roster",
					`${t.abbrev}_${t.tid}`,
					t.seasonAttrs.season,
				])
			}
			getTooltipTitle={teamName}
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

const PlotPanel = (charted: Charted) => {
	const {
		data,
		axes: [x, y],
	} = charted;
	return (
		<Panel
			title={fill(copy.teamGraphs.plotTitle, { y: y.title, x: x.title })}
			sub={fill(copy.teamGraphs.count, { count: data.length })}
		>
			{data.length === 0 ? (
				<EmptyState>{copy.teamGraphs.empty}</EmptyState>
			) : (
				<PlotChart {...charted} />
			)}
		</Panel>
	);
};

const nameColumn = (): Column<Plotted[number]> => ({
	key: "team",
	label: copy.terms.team.label,
	align: "left",
	fill: true,
	ascendingFirst: true,
	sortValue: (row) => teamName(row.row),
	cell: (row) => (
		<TeamCell
			tid={row.row.tid}
			name={{ text: teamName(row.row) }}
			season={row.row.seasonAttrs.season}
		/>
	),
});

const PlotTable = ({ plot, data, axes }: Charted) => {
	const { userTid } = useLocal(["userTid"]);
	const search = useNameSearch(
		data,
		(row) => teamName(row.row),
		copy.leagueTable.findTeam,
	);
	const table = useLeagueTable({
		name: "team-graphs",
		columns: plottedColumns(nameColumn(), axes),
		rows: search.rows,
		rowKey: (row) => row.row.tid,
		isSubject: (row) => row.row.tid === userTid,
		initialSort: plottedSort(axes[0]),
		resetKey: `${search.query}-${plot.stat.join()}-${plot.statType.join()}`,
		empty: copy.teamGraphs.empty,
	});
	return (
		<Panel
			title={copy.teamGraphs.tableTitle}
			sub={fill(copy.teamGraphs.count, { count: search.rows.length })}
			actions={search.search}
			flush
		>
			{table.body}
		</Panel>
	);
};

const axisParams = (props: ViewProps, axis: "X" | "Y"): TeamAxis => ({
	season: props[`season${axis}`],
	statType: props[`statType${axis}`],
	playoffs: props[`playoffs${axis}`],
	stat: props[`stat${axis}`],
});

// Two team measures against each other across the league, with the chart on top and every plotted team with its value and place on each axis below it
const TeamGraphs = (props: ViewProps) => {
	const graph = { x: axisParams(props, "X"), y: axisParams(props, "Y") };
	const state = useTeamGraphsState(graph);
	const seasons: [number, number] = [props.seasonX, props.seasonY];
	const plot: PlotProps = {
		teams: [props.teamsX, props.teamsY],
		stat: [props.statX, props.statY],
		statType: [props.statTypeX, props.statTypeY],
	};
	const axes: Axes = [
		plotAxis(plot.stat[0], plot.statType[0]),
		plotAxis(plot.stat[1], plot.statType[1]),
	];
	const charted = { plot, axes, data: plottedRows(plottedTeams(plot), axes) };
	return (
		<AnalyticsLayout
			header={{ title: copy.teamGraphs.title }}
			controls={
				<GraphControls
					onSwap={state.swap}
					axes={
						<>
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
						</>
					}
				/>
			}
			chart={<PlotPanel {...charted} />}
		>
			<PlotTable {...charted} />
		</AnalyticsLayout>
	);
};

export default TeamGraphs;
