import type {
	FootballAnalytics,
	LeagueRow,
	LeagueTabData,
} from "@fne/football";
import {
	FilterBar,
	Key,
	KeyItem,
	Panel,
	Scatter,
	Segmented,
	Stack,
	useViewState,
	type ScatterPoint,
} from "@fne/ui";
import { diffText, fmt, metricTip, middle, teamUrl } from "./format.ts";
import { Figures, LeagueMetric } from "./figures.tsx";
import {
	higherIsBetter,
	metricOf,
	MODES,
	netOf,
	readAxis,
	type AxisSpec,
	type Mode,
	type ScatterSpec,
} from "./leagueModel.ts";
import { LeagueTable } from "./LeagueTable.tsx";
import type { TabProps } from "./parts.ts";
import { copy } from "../../copy.ts";

const TEXT = copy.footballAnalytics.league;
const HEIGHT = 460;

type Props = { data: FootballAnalytics; league: LeagueTabData };

const toPoint = (
	data: FootballAnalytics,
	row: LeagueRow,
	spec: ScatterSpec,
): ScatterPoint => ({
	id: row.team.tid,
	name: `${row.team.region} ${row.team.name}`,
	tag: row.team.abbrev,
	x: readAxis(spec.x)(row),
	y: readAxis(spec.y)(row),
	subject: row.team.tid === data.team.tid,
	mine: row.team.tid === data.userTid,
	href: teamUrl("team", row.team, data.season),
});

const axis = (league: LeagueTabData, spec: AxisSpec) => {
	const metric = metricOf(league, spec.key);
	return {
		label: spec.label,
		format: (v: number) => fmt(v, metric.format, metric.key),
		median: middle(league.rows.map(readAxis(spec))),
		invert: spec.invert,
	};
};

const AxisFigure = ({ data, league, spec }: Props & { spec: AxisSpec }) => {
	const metric = metricOf(league, spec.key);
	const read = readAxis(spec);
	const own = league.rows.find((row) => row.team.tid === data.team.tid);
	return own ? (
		<LeagueMetric
			label={spec.label}
			tip={metricTip(spec.key)}
			value={read(own)}
			values={league.rows.map(read)}
			format={(v) => fmt(v, metric.format, metric.key)}
			diff={(v) => diffText(v, metric.format)}
			higherIsBetter={higherIsBetter(metric, spec)}
		/>
	) : null;
};

const NetFigure = ({ data, league, mode }: Props & { mode: Mode }) => {
	const net = netOf(mode.netKey);
	const own = league.rows.find((row) => row.team.tid === data.team.tid);
	return own ? (
		<LeagueMetric
			label={mode.net.label}
			tip={mode.net.tip}
			value={net(own)}
			values={league.rows.map(net)}
			format={mode.netFormat}
			diff={mode.netFormat}
			higherIsBetter
		/>
	) : null;
};

const ChartKey = ({ data }: { data: FootballAnalytics }) => (
	<Key>
		<KeyItem kind="dot" color="var(--accent)">
			{data.team.region}
		</KeyItem>
		{data.userTid === data.team.tid ? null : (
			<KeyItem kind="ring">{copy.terms.yourTeam.label}</KeyItem>
		)}
		<KeyItem kind="dot">{TEXT.otherTeams}</KeyItem>
		<KeyItem kind="dashed">{TEXT.median}</KeyItem>
	</Key>
);

const TeamChart = ({
	data,
	league,
	mode,
	spec,
}: Props & { mode: Mode; spec: ScatterSpec }) => (
	<Panel
		title={spec.title}
		tip={spec.tip}
		sub={TEXT.openTeam}
		actions={<ChartKey data={data} />}
	>
		<Stack gap="lg">
			<Figures>
				<AxisFigure data={data} league={league} spec={spec.x} />
				<AxisFigure data={data} league={league} spec={spec.y} />
				{spec.net ? (
					<NetFigure data={data} league={league} mode={mode} />
				) : null}
			</Figures>
			<Scatter
				label={spec.title}
				height={HEIGHT}
				labelAll
				points={league.rows.map((row) => toPoint(data, row, spec))}
				x={axis(league, spec.x)}
				y={axis(league, spec.y)}
			/>
		</Stack>
	</Panel>
);

// Every team on one chart at a time, picked above it, with the team's own place on each axis, then all teams on every measure
export const LeagueTab = ({ data, tab, frame }: TabProps<LeagueTabData>) => {
	const mode = MODES[data.tracked ? "tracked" : "box"];
	const [picked, setPicked] = useViewState("chart", mode.scatters[0]!.id);
	const spec = mode.scatters.find((s) => s.id === picked) ?? mode.scatters[0]!;
	return frame({
		controls: (
			<FilterBar>
				<Segmented
					label={TEXT.chartLabel}
					items={mode.scatters.map((s) => ({ id: s.id, label: s.title }))}
					value={spec.id}
					onChange={setPicked}
				/>
			</FilterBar>
		),
		chart: <TeamChart data={data} league={tab} mode={mode} spec={spec} />,
		body: <LeagueTable data={data} league={tab} mode={mode} />,
	});
};
