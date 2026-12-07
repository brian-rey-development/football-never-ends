import { ordinal } from "@fne/kernel";
import type { ReactNode } from "react";
import { fill, uiStrings } from "../host.ts";
import { Text } from "../text/Text.tsx";
import { Tip } from "../text/Tip.tsx";

// Where the value places among its peers, such as 8th of 32 teams. group is the plural noun of the peers, from the app's copy
export type MetricRank = { rank: number; count: number; group: string };

// The difference from the league average, already formatted with its sign, and which direction is good for this measure
export type MetricAverage = {
	diff: number;
	text: string;
	higherIsBetter: boolean;
};

type MetricProps = {
	label: string;
	tip?: ReactNode;
	value: ReactNode;
	rank?: MetricRank;
	average?: MetricAverage;
	// A plain line of context where no rank exists, such as how many of a count are urgent
	note?: ReactNode;
};

const rankText = ({ rank, count, group }: MetricRank) =>
	fill(uiStrings().metric.rank, {
		rank: ordinal(rank),
		count: `${count} ${group}`,
	});

const AverageLine = ({ diff, text, higherIsBetter }: MetricAverage) => {
	if (diff === 0) {
		return <Text tone="muted">{uiStrings().metric.atAverage}</Text>;
	}
	const good = diff > 0 === higherIsBetter;
	return (
		<Text tone={good ? "better" : "worse"}>
			{fill(uiStrings().metric.vsAverage, { diff: text })}
		</Text>
	);
};

const MetricContext = ({
	rank,
	average,
	note,
}: Pick<MetricProps, "rank" | "average" | "note">) => (
	<>
		{rank ? <span className="ds-metric-rank">{rankText(rank)}</span> : null}
		{note ? <span className="ds-metric-rank">{note}</span> : null}
		{average ? (
			<span className="ds-metric-avg">
				<AverageLine {...average} />
			</span>
		) : null}
	</>
);

// A value with the context that makes it mean something: its label, its rank among peers and its distance from the league average. The color of the difference repeats what its sign and words already say
export const Metric = ({ label, tip, value, ...context }: MetricProps) => (
	<div className="ds-metric">
		<span className="ds-metric-label">
			{tip ? <Tip tip={tip}>{label}</Tip> : label}
		</span>
		<span className="ds-metric-value">{value}</span>
		<MetricContext {...context} />
	</div>
);
