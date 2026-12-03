import {
	BarList,
	DotStrip,
	EmptyState,
	Grid,
	GridColumn,
	Key,
	KeyItem,
	Panel,
	Tip,
	type BarRow,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import type { MetricGroup } from "./labels.ts";
import { metricRows, type Metric, type MetricRowData } from "./metricRows.ts";
import type { StrategyState } from "./useGmStrategy.ts";

type PanelSpec = {
	group: MetricGroup;
	title: string;
	empty: string;
};

const { panels } = copy.gm.strategy;

const LEFT: PanelSpec[] = [
	{ group: "acquisitions", ...panels.acquisitions },
	{ group: "mix", ...panels.mix },
];

const RIGHT: PanelSpec[] = [
	{ group: "cap", ...panels.cap },
	{ group: "exposure", ...panels.exposure },
];

const StrategyKey = () => (
	<Key>
		<KeyItem kind="dot" color="var(--ink-4)">
			{copy.gm.strategy.key.teams}
		</KeyItem>
		<KeyItem kind="dot" color="var(--accent)">
			{copy.gm.strategy.key.subject}
		</KeyItem>
		<KeyItem kind="tick">{copy.gm.strategy.key.median}</KeyItem>
	</Key>
);

const barRow = (row: MetricRowData): BarRow => ({
	key: row.key,
	label: <Tip tip={row.def.tip}>{row.def.label}</Tip>,
	note: `${row.rank}. ${row.note}`,
	bar: (
		<DotStrip
			values={row.league}
			subject={row.raw}
			median={row.median}
			label={fill(copy.gm.strategy.dotLabel, {
				label: row.def.label,
				rank: row.rank,
			})}
		/>
	),
	value: row.value,
});

const MetricPanel = ({
	spec,
	metrics,
}: {
	spec: PanelSpec;
	metrics: readonly Metric[];
}) => {
	const rows = metricRows(metrics, spec.group);
	return (
		<Panel
			title={spec.title}
			actions={rows.length > 0 ? <StrategyKey /> : undefined}
		>
			{rows.length > 0 ? (
				<BarList
					label={spec.title}
					head={copy.gm.strategy.head}
					rows={rows.map(barRow)}
					noteBelow
				/>
			) : (
				<EmptyState>{spec.empty}</EmptyState>
			)}
		</Panel>
	);
};

const Column = ({
	specs,
	metrics,
}: {
	specs: PanelSpec[];
	metrics: readonly Metric[];
}) => (
	<GridColumn span={6}>
		{specs.map((spec) => (
			<MetricPanel key={spec.group} spec={spec} metrics={metrics} />
		))}
	</GridColumn>
);

const Placeholder = ({ children }: { children: string }) => (
	<Grid>
		<Panel title={copy.gm.strategy.title} span={12}>
			<EmptyState>{children}</EmptyState>
		</Panel>
	</Grid>
);

export const Strategy = ({ strategy }: { strategy: StrategyState }) => {
	if (strategy.status === "loading") {
		return <Placeholder>{copy.gm.strategy.loading}</Placeholder>;
	}
	if (strategy.status !== "ready") {
		return <Placeholder>{copy.gm.strategy.unavailable}</Placeholder>;
	}
	const { metrics } = strategy.evidence;
	if (metrics.length === 0) {
		return <Placeholder>{copy.gm.strategy.noTeam}</Placeholder>;
	}
	return (
		<Grid>
			<Column specs={LEFT} metrics={metrics} />
			<Column specs={RIGHT} metrics={metrics} />
		</Grid>
	);
};
