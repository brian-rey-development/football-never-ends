import type { View } from "@fne/contract";
import { EmptyState, NumberField, Panel, Stack } from "@fne/ui";
import { LabeledField } from "../../components/LabeledField.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { GraphPage } from "./GraphPage.tsx";
import {
	getFormattedStat,
	getStatsWithLabels,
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
	plot.statType[i] === "bio" &&
	plot.stat[i] === "draftPosition" &&
	player.draft.round === 0 ? (
		<div>{copy.playerGraphs.undrafted}</div>
	) : (
		<div>
			{getFormattedStat(value, plot.stat[i], plot.statType[i])} {title}
		</div>
	);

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
	const data = plottedPlayers(plot);
	if (data.length === 0) {
		return <EmptyState>{copy.playerGraphs.empty}</EmptyState>;
	}
	return (
		<StatGraph<GraphPlayer>
			data={data}
			descShort={titles}
			descLong={descs}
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

const Plot = (plot: PlotProps) => {
	const [x, y] = [
		getStatsWithLabels([plot.stat[0]], plot.statType[0])[0]!,
		getStatsWithLabels([plot.stat[1]], plot.statType[1])[0]!,
	];
	return (
		<Panel
			title={fill(copy.playerGraphs.plotTitle, { y: y.title, x: x.title })}
		>
			<PlotChart
				plot={plot}
				titles={[x.title, y.title]}
				descs={[x.desc, y.desc]}
			/>
		</Panel>
	);
};

const axisOf = (props: Props, axis: "X" | "Y"): PlayerAxis => ({
	season: props[`season${axis}`],
	statType: props[`statType${axis}`],
	playoffs: props[`playoffs${axis}`],
	stat: props[`stat${axis}`],
});

const PlayerGraphs = (props: Props) => {
	const graph = {
		x: axisOf(props, "X"),
		y: axisOf(props, "Y"),
		minGames: props.minGames,
	};
	const state = usePlayerGraphsState(graph);
	const minGames = Number.parseInt(props.minGames) || 0;
	return (
		<GraphPage
			title={copy.playerGraphs.title}
			onSwap={state.swap}
			controls={
				<Stack>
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
					<LabeledField label={copy.playerGraphs.minGames}>
						<NumberField
							label={copy.playerGraphs.minGames}
							value={props.minGames}
							min={0}
							max={MAX_GAMES}
							onChange={state.setMinGames}
						/>
					</LabeledField>
				</Stack>
			}
		>
			<Plot
				players={[props.playersX, props.playersY]}
				stat={[props.statX, props.statY]}
				statType={[props.statTypeX, props.statTypeY]}
				minGames={minGames}
			/>
		</GraphPage>
	);
};

export default PlayerGraphs;
