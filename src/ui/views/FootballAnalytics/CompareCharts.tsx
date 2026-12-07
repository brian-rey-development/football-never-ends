import type { AnalyticsMetric, CompareTabData } from "@fne/football";
import { Key, KeyItem, Lines, Panel, Scatter } from "@fne/ui";
import { playerUrl } from "../../util/links.ts";
import { cap, metricOf, rowOf, show } from "./compareModel.ts";
import { middle, shortName } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics.compare;
const WEEK_HEIGHT = 300;
const CAP_HEIGHT = 400;

const weekTip = (tab: CompareTabData, m: AnalyticsMetric, i: number) =>
	fill(TEXT.byWeek.weekTip, {
		week: tab.weeks[i]!,
		rows: tab.byWeek
			.map((s) =>
				fill(TEXT.byWeek.playerValue, {
					name: shortName(rowOf(tab, s.pid).name),
					value:
						s.values[i] === undefined
							? TEXT.byWeek.didNotPlay
							: show(m, s.values[i]!),
				}),
			)
			.join(", "),
	});

// The compared players week by week on the measure that defines the position, against the league median
export const ByWeek = ({ tab }: { tab: CompareTabData }) => {
	const m = metricOf(tab, tab.key);
	const title = fill(TEXT.byWeek.title, { metric: m.label });
	return (
		<Panel title={title} sub={TEXT.byWeek.meta} tip={TEXT.byWeek.tip}>
			<Lines
				height={WEEK_HEIGHT}
				label={title}
				format={(v) => show(m, v)}
				xTitle={copy.terms.week.label}
				yTitle={m.label}
				references={[
					{
						value: middle(tab.rows.map((r) => r.values[m.key]!)),
						label: copy.footballAnalytics.league.median,
					},
				]}
				x={tab.weeks.map((w) => ({ key: w, label: String(w) }))}
				series={tab.byWeek.map((s, i) => ({
					key: String(s.pid),
					label: shortName(rowOf(tab, s.pid).name),
					tone: i === 0 ? "accent" : "muted",
					values: s.values,
				}))}
				tip={(i) => weekTip(tab, m, i)}
				focusable
			/>
		</Panel>
	);
};

const CapKey = ({ tab }: { tab: CompareTabData }) => (
	<Key>
		<KeyItem kind="dot" color="var(--accent)">
			{shortName(rowOf(tab, tab.selected[0]!).name)}
		</KeyItem>
		{tab.selected.length > 1 ? (
			<KeyItem kind="ring">{TEXT.capChart.keyCompared}</KeyItem>
		) : null}
		<KeyItem kind="dot">{copy.footballAnalytics.players.keyOthers}</KeyItem>
		<KeyItem kind="dashed">{copy.footballAnalytics.league.median}</KeyItem>
	</Key>
);

// What each qualified player costs against what he produces, so a cheaper target with the same production stands out
export const CapChart = ({ tab }: { tab: CompareTabData }) => {
	const m = metricOf(tab, tab.key);
	const rows = tab.rows.filter((r) => r.capHit !== undefined);
	const title = fill(TEXT.capChart.title, { metric: m.label });
	return (
		<Panel
			title={title}
			sub={TEXT.capChart.meta}
			tip={TEXT.capChart.tip}
			actions={<CapKey tab={tab} />}
		>
			<Scatter
				label={title}
				height={CAP_HEIGHT}
				labelAll
				points={rows.map((r) => ({
					id: r.pid,
					name: `${r.name}, ${r.abbrev}`,
					tag: tab.selected.includes(r.pid) ? shortName(r.name) : undefined,
					x: r.capHit!,
					y: r.values[m.key]!,
					subject: r.pid === tab.selected[0],
					mine: tab.selected.includes(r.pid) && r.pid !== tab.selected[0],
					href: playerUrl(r.pid),
				}))}
				x={{
					label: copy.footballAnalytics.capHit,
					format: cap,
					median: middle(rows.map((r) => r.capHit!)),
				}}
				y={{
					label: m.label,
					format: (v) => show(m, v),
					median: middle(rows.map((r) => r.values[m.key]!)),
					invert: m.lowerIsBetter,
				}}
			/>
		</Panel>
	);
};
