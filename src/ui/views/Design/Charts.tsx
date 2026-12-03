import { Grid, SectionHeading } from "@fne/ui";
import { copy } from "../../copy.ts";
import { BoxPlotDemo } from "./charts/BoxPlotDemo.tsx";
import { BulletDemo } from "./charts/BulletDemo.tsx";
import { DensityDemo } from "./charts/DensityDemo.tsx";
import { DotPlotDemo } from "./charts/DotPlotDemo.tsx";
import { HeatmapDemo } from "./charts/HeatmapDemo.tsx";
import { HistogramDemo } from "./charts/HistogramDemo.tsx";
import { LinesDemo } from "./charts/LinesDemo.tsx";
import { SlopeDemo } from "./charts/SlopeDemo.tsx";
import { SparklineDemo } from "./charts/SparklineDemo.tsx";
import { StackedColumnsDemo } from "./charts/StackedColumnsDemo.tsx";
import { WaterfallDemo } from "./charts/WaterfallDemo.tsx";

const GROUPS = [
	{
		title: copy.designCharts.trend,
		demos: [SparklineDemo, LinesDemo, SlopeDemo],
	},
	{
		title: copy.designCharts.distribution,
		demos: [HistogramDemo, BoxPlotDemo, DensityDemo],
	},
	{
		title: copy.designCharts.comparison,
		demos: [DotPlotDemo, BulletDemo, HeatmapDemo],
	},
	{
		title: copy.designCharts.composition,
		demos: [StackedColumnsDemo, WaterfallDemo],
	},
] as const;

// The chart primitives grouped by the job each one does, so a screen picks its form by the question it answers
export const Charts = () => (
	<>
		{GROUPS.map(({ title, demos }) => (
			<section key={title}>
				<SectionHeading>{title}</SectionHeading>
				<Grid>
					{demos.map((Demo) => (
						<Demo key={Demo.name} />
					))}
				</Grid>
			</section>
		))}
	</>
);
