import { signed } from "@fne/kernel";
import {
	isGame,
	ONE_SCORE_MARGIN,
	type ScheduleGame,
	type ScheduleSummary,
} from "@fne/football";
import { EmptyState, Panel, StatGrid, type StatItem } from "@fne/ui";
import { Columns, type ColumnDatum } from "@fne/ui";
import { percentText, recordText, scoreText } from "./format.ts";
import type { TeamInfo } from "../../util/teamMark.ts";
import { copy, fill } from "../../copy.ts";

const CHART_HEIGHT = 190;
const EVEN_ODDS = 50;
const MIN_POINTS = 2;
const ONE_DECIMAL = 1;

const ONE_SCORE_TIP = fill(copy.schedule.charts.oneScoreTip, {
	margin: ONE_SCORE_MARGIN,
});

const regularGames = (summary: ScheduleSummary) =>
	summary.rows.filter(isGame).filter((g) => !g.playoffs);

const tipFor = (
	game: ScheduleGame,
	opp: TeamInfo | undefined,
	value: string,
) => (
	<>
		<b>{fill(copy.gameShared.weekNumber, { week: game.week ?? "" })}</b>{" "}
		{game.home ? copy.gameShared.vs : copy.gameShared.at} {opp?.abbrev}
		<br />
		{value}
	</>
);

const oddsColumns = (
	games: readonly ScheduleGame[],
	teams: readonly TeamInfo[],
): ColumnDatum[] =>
	games.map((g) => ({
		id: g.gid,
		label: teams[g.oppTid]?.abbrev ?? "",
		value: Math.round((g.winProb ?? 0) * 100),
		tip: tipFor(g, teams[g.oppTid], percentText(g.winProb ?? 0)),
	}));

const expectedItems = (
	summary: ScheduleSummary,
	expected: number,
): StatItem[] => [
	{
		label: copy.schedule.charts.expectedWins,
		tip: copy.schedule.charts.expectedTip,
		value: expected.toFixed(ONE_DECIMAL),
	},
	{
		label: copy.schedule.charts.projectedWins,
		value: (summary.record.won + expected).toFixed(ONE_DECIMAL),
	},
];

export const RemainingBlock = ({
	summary,
	teams,
}: {
	summary: ScheduleSummary;
	teams: readonly TeamInfo[];
}) => {
	const ahead = regularGames(summary).filter((g) => g.result === undefined);
	if (ahead.length < MIN_POINTS || summary.expectedWins === undefined) {
		return null;
	}
	return (
		<Panel
			title={copy.schedule.charts.remainingTitle}
			meta={copy.schedule.charts.remainingMeta}
		>
			<Columns
				columns={oddsColumns(ahead, teams)}
				reference={EVEN_ODDS}
				yLabel={copy.schedule.charts.winPct}
				format={(v) => `${v}%`}
				height={CHART_HEIGHT}
				label={copy.schedule.charts.remainingLabel}
			/>
			<StatGrid
				items={expectedItems(summary, summary.expectedWins)}
				size="sm"
				columns={2}
			/>
		</Panel>
	);
};

const marginColumns = (
	games: readonly ScheduleGame[],
	teams: readonly TeamInfo[],
): ColumnDatum[] =>
	games.flatMap((g) =>
		g.result
			? [
					{
						id: g.gid,
						label: String(g.week),
						value: g.result.pts - g.result.oppPts,
						tip: tipFor(
							g,
							teams[g.oppTid],
							`${g.result.outcome} ${scoreText(g.result.pts, g.result.oppPts)}`,
						),
					},
				]
			: [],
	);

const marginItems = (summary: ScheduleSummary): StatItem[] => [
	{
		label: copy.schedule.charts.oneScore,
		tip: ONE_SCORE_TIP,
		value: recordText(summary.oneScore),
	},
	{
		label: copy.schedule.charts.averageMargin,
		value: signed(summary.averageMargin ?? 0, ONE_DECIMAL),
	},
];

export const MarginBlock = ({
	summary,
	teams,
}: {
	summary: ScheduleSummary;
	teams: readonly TeamInfo[];
}) => {
	const played = regularGames(summary).filter((g) => g.result !== undefined);
	if (played.length < MIN_POINTS) {
		return (
			<Panel title={copy.schedule.charts.marginTitle}>
				<EmptyState>{copy.schedule.charts.marginAvailable}</EmptyState>
			</Panel>
		);
	}
	return (
		<Panel
			title={copy.schedule.charts.marginTitle}
			meta={copy.schedule.charts.marginMeta}
		>
			<Columns
				columns={marginColumns(played, teams)}
				reference={0}
				yLabel={copy.schedule.charts.margin}
				format={(v) => signed(v)}
				height={CHART_HEIGHT}
				label={copy.schedule.charts.marginLabel}
			/>
			<StatGrid items={marginItems(summary)} size="sm" columns={2} />
		</Panel>
	);
};
