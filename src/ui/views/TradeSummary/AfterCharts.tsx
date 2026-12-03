import type { View } from "@fne/contract";
import { Grid, GridColumn, Panel } from "@fne/ui";
import { Lines, type LineReference, type LineSeries } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { chartKinds } from "./model.ts";

type Props = Pick<
	View<"tradeSummary">,
	"season" | "seasonsToPlot" | "teams" | "usePts"
>;
type SeasonTeam = Props["seasonsToPlot"][number]["teams"][number];

const HEIGHT = 220;
const TONES = ["accent", "ink"] as const;

const EVEN: LineReference[] = [
	{ value: 0.5, label: copy.tradeSummary.charts.evenRecord, tone: "ink" },
];

const pct = (v: number) => v.toFixed(3).replace(/^0/, "");

const seriesOf = (
	props: Props,
	value: (t: SeasonTeam) => number | undefined,
): LineSeries[] =>
	props.teams.map((team, i) => ({
		key: String(team.tid),
		label: team.abbrev,
		tone: TONES[i]!,
		values: props.seasonsToPlot.map((row) => value(row.teams[i]!)),
	}));

const xOf = (props: Props) =>
	props.seasonsToPlot.map((row) => ({
		key: row.season,
		label: String(row.season),
		sub:
			row.season === props.season
				? copy.tradeSummary.charts.tradeMarker
				: undefined,
	}));

const recordLine = (t: SeasonTeam, abbrev: string) => {
	const { didNotPlay, record, recordRounds } = copy.tradeSummary.charts;
	if (t.won === undefined) {
		return fill(didNotPlay, { abbrev });
	}
	const values = {
		abbrev,
		record: helpers.formatRecord({
			won: t.won,
			lost: t.lost ?? 0,
			tied: t.tied,
			otl: t.otl,
		}),
	};
	return t.roundsWonText
		? fill(recordRounds, { ...values, rounds: t.roundsWonText.toLowerCase() })
		: fill(record, values);
};

const tipOf =
	(props: Props, line: (t: SeasonTeam, abbrev: string) => string) =>
	(i: number) => {
		const row = props.seasonsToPlot[i]!;
		return (
			<>
				<b>{row.season}</b>
				{props.teams.map((team, j) => (
					<div key={team.tid}>{line(row.teams[j]!, team.abbrev)}</div>
				))}
			</>
		);
	};

const avText = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

const WinChart = (props: Props) => (
	<Panel title={copy.tradeSummary.charts.winPercentage}>
		<Lines
			height={HEIGHT}
			label={copy.tradeSummary.charts.winPercentageLabel}
			format={pct}
			xTitle={copy.tradeSummary.charts.xTitle}
			yTitle={copy.tradeSummary.charts.winYTitle}
			references={EVEN}
			x={xOf(props)}
			series={seriesOf(props, (t) => (props.usePts ? t.ptsPct : t.winp))}
			tip={tipOf(props, recordLine)}
		/>
	</Panel>
);

const AvChart = (props: Props) => (
	<Panel title={copy.terms.tradeAv.label}>
		<Lines
			height={HEIGHT}
			label={copy.tradeSummary.charts.avLabel}
			format={avText}
			xTitle={copy.tradeSummary.charts.xTitle}
			yTitle={copy.tradeSummary.charts.avYTitle}
			x={xOf(props)}
			series={seriesOf(props, (t) =>
				t.won === undefined ? undefined : (t.statTeam ?? 0),
			)}
			tip={tipOf(props, (t, abbrev) =>
				fill(copy.tradeSummary.charts.avLine, {
					abbrev,
					av: t.statTeam ?? 0,
				}),
			)}
		/>
	</Panel>
);

const CHARTS = { win: WinChart, av: AvChart };

// Each team's record and the value its new players produced for it, from just before the trade to now
export const AfterCharts = (props: Props) => {
	const charts = chartKinds(props.seasonsToPlot).map((kind) => CHARTS[kind]);
	return charts.length === 0 ? null : (
		<Grid>
			{charts.map((Chart) => (
				<GridColumn key={Chart.name} span={charts.length === 1 ? 12 : 6}>
					<Chart {...props} />
				</GridColumn>
			))}
		</Grid>
	);
};
