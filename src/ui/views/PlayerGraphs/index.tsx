import type { View } from "@fne/contract";
import {
	AnalyticsLayout,
	EmptyState,
	FormField,
	NumberField,
	Panel,
	type Column,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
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
import { GraphControls } from "./GraphControls.tsx";
import {
	getFormattedStat,
	isUndrafted,
	plotAxis,
	plottedPlayers,
	type GraphPlayer,
} from "./model.ts";
import { PickStat } from "./PickStat.tsx";
import { StatGraph } from "./ScatterPlot.tsx";
import {
	usePlayerGraphsState,
	type PlayerAxis,
} from "./usePlayerGraphsState.ts";

type Props = View<"playerGraphs">;

const MAX_GAMES = 99;

type PlotProps = {
	players: [GraphPlayer[], GraphPlayer[]];
	stat: [string, string];
	statType: [string, string];
	minGames: number;
};

type Plotted = PlottedRow<GraphPlayer>[];
type Axes = readonly [PlotAxis<GraphPlayer>, PlotAxis<GraphPlayer>];
type Charted = { plot: PlotProps; data: Plotted; axes: Axes };

const Tip = ({
	value,
	player,
	i,
	plot,
	title,
}: {
	value: number;
	player: GraphPlayer;
	i: 0 | 1;
	plot: PlotProps;
	title: string;
}) =>
	isUndrafted(player, plot.stat[i], plot.statType[i]) ? (
		<div>{copy.playerGraphs.undrafted}</div>
	) : (
		<div>
			{getFormattedStat(value, plot.stat[i], plot.statType[i])} {title}
		</div>
	);

const PlotChart = ({ plot, data, axes: [x, y] }: Charted) => {
	const { userTid } = useLocal(["userTid"]);
	const titles: [string, string] = [x.title, y.title];
	return (
		<StatGraph<GraphPlayer>
			data={data}
			descShort={titles}
			descLong={[x.desc, y.desc]}
			getKey={(p) => p.pid}
			getLink={(p) => helpers.leagueUrl(["player", p.pid])}
			getTooltipTitle={(p) => p.name}
			renderTooltip={(value, player, i) => (
				<Tip
					key={i}
					value={value}
					player={player}
					i={i === 0 ? 0 : 1}
					plot={plot}
					title={titles[i]!}
				/>
			)}
			isSubject={(row) => row.tid === userTid}
			reverseAxis={[false, false]}
			stat={plot.stat}
			statType={plot.statType}
			keyLabels={copy.playerGraphs.key}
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
			title={fill(copy.playerGraphs.plotTitle, { y: y.title, x: x.title })}
			sub={fill(copy.playerGraphs.count, { count: data.length })}
		>
			{data.length === 0 ? (
				<EmptyState>{copy.playerGraphs.empty}</EmptyState>
			) : (
				<PlotChart {...charted} />
			)}
		</Panel>
	);
};

const PlayerNameCell = ({ player }: { player: GraphPlayer }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<PlayerCell
			pid={player.pid}
			name={player.name}
			sub={[teamInfoCache[player.tid]?.abbrev]}
		/>
	);
};

const nameColumn = (): Column<Plotted[number]> => ({
	key: "player",
	label: copy.terms.player.label,
	align: "left",
	fill: true,
	ascendingFirst: true,
	sortValue: (row) => row.row.name,
	cell: (row) => <PlayerNameCell player={row.row} />,
});

const PlotTable = ({ plot, data, axes }: Charted) => {
	const { userTid } = useLocal(["userTid"]);
	const search = useNameSearch(
		data,
		(row) => row.row.name,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: "player-graphs",
		columns: plottedColumns(nameColumn(), axes),
		rows: search.rows,
		rowKey: (row) => row.row.pid,
		isSubject: (row) => row.row.tid === userTid,
		initialSort: plottedSort(axes[0]),
		resetKey: `${search.query}-${plot.stat.join()}-${plot.statType.join()}`,
		empty: copy.playerGraphs.empty,
	});
	return (
		<Panel
			title={copy.playerGraphs.tableTitle}
			sub={fill(copy.playerGraphs.count, { count: search.rows.length })}
			actions={search.search}
			flush
		>
			{table.body}
		</Panel>
	);
};

const axisParams = (props: Props, axis: "X" | "Y"): PlayerAxis => ({
	season: props[`season${axis}`],
	statType: props[`statType${axis}`],
	playoffs: props[`playoffs${axis}`],
	stat: props[`stat${axis}`],
});

// Two player measures against each other across the league, with the chart on top and every plotted player with his value and place on each axis below it
const PlayerGraphs = (props: Props) => {
	const graph = {
		x: axisParams(props, "X"),
		y: axisParams(props, "Y"),
		minGames: props.minGames,
	};
	const state = usePlayerGraphsState(graph);
	const plot: PlotProps = {
		players: [props.playersX, props.playersY],
		stat: [props.statX, props.statY],
		statType: [props.statTypeX, props.statTypeY],
		minGames: Number.parseInt(props.minGames) || 0,
	};
	const axes: Axes = [
		plotAxis(plot.stat[0], plot.statType[0]),
		plotAxis(plot.stat[1], plot.statType[1]),
	];
	const charted = { plot, axes, data: plottedRows(plottedPlayers(plot), axes) };
	return (
		<AnalyticsLayout
			header={{ title: copy.playerGraphs.title }}
			controls={
				<GraphControls
					onSwap={state.swap}
					axes={
						<>
							<PickStat
								axis="x"
								stats={props.statsX}
								state={graph.x}
								change={state.changeAxis}
							/>
							<PickStat
								axis="y"
								stats={props.statsY}
								state={graph.y}
								change={state.changeAxis}
							/>
						</>
					}
					extra={
						<FormField label={copy.playerGraphs.minGames}>
							<NumberField
								label={copy.playerGraphs.minGames}
								value={props.minGames}
								min={0}
								max={MAX_GAMES}
								onChange={state.setMinGames}
							/>
						</FormField>
					}
				/>
			}
			chart={<PlotPanel {...charted} />}
		>
			<PlotTable {...charted} />
		</AnalyticsLayout>
	);
};

export default PlayerGraphs;
