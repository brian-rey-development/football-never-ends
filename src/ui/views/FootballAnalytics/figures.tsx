import type { ReactNode } from "react";
import type { Ranked } from "@fne/football";
import { Cluster, Metric } from "@fne/ui";
import { mean } from "../../components/leagueTable/averages.ts";
import { copy } from "../../copy.ts";

const GROUP = copy.footballAnalytics.teamsGroup;

// Key figures in one row above the chart, each with its place among the teams
export const Figures = ({ children }: { children: ReactNode }) => (
	<Cluster gap="lg">{children}</Cluster>
);

export const RankedMetric = ({
	label,
	tip,
	ranked,
	format,
	count,
}: {
	label: string;
	tip?: string;
	ranked: Ranked;
	format: (value: number) => string;
	count: number;
}) => (
	<Metric
		label={label}
		tip={tip}
		value={format(ranked.value)}
		rank={{ rank: ranked.rank, count, group: GROUP }}
	/>
);

const placeOf = (value: number, values: readonly number[], higher: boolean) =>
	1 + values.filter((v) => (higher ? v > value : v < value)).length;

// A team's figure placed among every team's: its rank, and its difference from the league average unless the measure is a style, such as how often a team passes, where neither end is better
export const LeagueMetric = ({
	label,
	tip,
	value,
	values,
	format,
	diff,
	higherIsBetter,
}: {
	label: string;
	tip?: string;
	value: number;
	values: readonly number[];
	format: (value: number) => string;
	diff: (value: number) => string;
	higherIsBetter: boolean | undefined;
}) => {
	const average = mean(values) ?? value;
	return (
		<Metric
			label={label}
			tip={tip}
			value={format(value)}
			rank={{
				rank: placeOf(value, values, higherIsBetter ?? true),
				count: values.length,
				group: GROUP,
			}}
			average={
				higherIsBetter === undefined
					? undefined
					: {
							diff: value - average,
							text: diff(value - average),
							higherIsBetter,
						}
			}
		/>
	);
};
