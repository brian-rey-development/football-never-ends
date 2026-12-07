import type { FootballAnalytics, TeamTabData } from "@fne/football";
import { Grid, Lines, Panel, Stack, type LineSeries } from "@fne/ui";
import { navigateLeague, teamSlug } from "../../util/links.ts";
import { epa, metricTip, OUTCOME_CLASS, pct } from "./format.ts";
import { Figures, RankedMetric } from "./figures.tsx";
import type { TabProps } from "./parts.ts";
import { PairedTable, PlayerTable, UnitTable } from "./TeamTables.tsx";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics.team;
const HEAD = copy.footballAnalytics.header;
const WEEK_HEIGHT = 300;

const yards = (v: number) => v.toFixed(1);
const points = (v: number) => v.toFixed(2);

const EFFICIENCY = {
	epa: { label: copy.gameShared.stats.epaPerPlay, format: epa },
	yards: { label: copy.terms.yardsPerPlay.label, format: yards },
};

type Data = Omit<TabProps<TeamTabData>, "frame">;

const figuresOf = ({
	efficiency,
	pointsPerDrive,
}: FootballAnalytics["header"]) => {
	const kind = EFFICIENCY[efficiency.kind];
	const tip = efficiency.kind === "epa" ? metricTip("epa") : undefined;
	return [
		{ ...kind, tip, ranked: efficiency.offense },
		{
			...kind,
			tip,
			label: fill(HEAD.allowed, { label: kind.label }),
			ranked: efficiency.defense,
		},
		{
			label: HEAD.pointsPerDrive,
			format: points,
			ranked: pointsPerDrive.offense,
		},
		{
			label: HEAD.pointsPerDriveAllowed,
			format: points,
			ranked: pointsPerDrive.defense,
		},
	];
};

const TeamFigures = ({ data }: { data: FootballAnalytics }) => (
	<Figures>
		{figuresOf(data.header).map((figure) => (
			<RankedMetric key={figure.label} {...figure} count={data.teams.length} />
		))}
	</Figures>
);

const weekLines = (tracked: boolean, offense: number, defense: number) =>
	tracked ? (
		<>
			{fill(TEXT.offenseEpa, { epa: epa(offense) })}
			<br />
			{fill(TEXT.defenseEpa, { epa: epa(defense) })}
		</>
	) : (
		<>
			{fill(TEXT.offenseYards, { yards: yards(offense) })}
			<br />
			{fill(TEXT.defenseYards, { yards: yards(defense) })}
		</>
	);

const weekTip = (tab: TeamTabData, tracked: boolean, i: number) => {
	const week = tab.weeks[i]!;
	return (
		<>
			<b>
				{fill(TEXT.weekTitle, {
					week: week.week,
					result: week.result,
					score: week.score,
					opponent: week.opponent,
				})}
			</b>
			{week.offense === undefined || week.defense === undefined
				? TEXT.untracked
				: weekLines(tracked, week.offense, week.defense)}
		</>
	);
};

const weekSeries = (tab: TeamTabData): LineSeries[] => [
	{
		key: "offense",
		label: TEXT.offense,
		tone: "accent",
		values: tab.weeks.map((w) => w.offense),
	},
	{
		key: "defense",
		label: TEXT.defenseAllowed,
		tone: "ink",
		values: tab.weeks.map((w) => w.defense),
	},
];

const openWeek = (data: FootballAnalytics, gid: number | undefined) => {
	if (gid !== undefined) {
		navigateLeague(["game_log", teamSlug(data.team.tid), data.season, gid]);
	}
};

const WeeklyLines = ({ data, tab }: Data) => {
	const text = TEXT.efficiency;
	const { efficiency } = data.header;
	return (
		<Lines
			height={WEEK_HEIGHT}
			label={data.tracked ? text.label : text.boxLabel}
			format={EFFICIENCY[efficiency.kind].format}
			xTitle={copy.terms.week.label}
			yTitle={EFFICIENCY[efficiency.kind].label}
			references={[{ value: efficiency.offense.median, label: TEXT.medianKey }]}
			x={tab.weeks.map((week) => ({
				key: week.gid,
				label: String(week.week),
				sub: week.result,
				subClass: OUTCOME_CLASS[week.result],
			}))}
			series={weekSeries(tab)}
			tip={(i) => weekTip(tab, data.tracked, i)}
			onPick={(i) => openWeek(data, tab.weeks[i]?.gid)}
		/>
	);
};

const WeeklyChart = ({ data, tab }: Data) => {
	const text = TEXT.efficiency;
	return (
		<Panel
			title={text.title}
			sub={data.tracked ? text.meta : text.boxMeta}
			tip={data.tracked ? text.tip : text.boxTip}
		>
			<Stack gap="lg">
				<TeamFigures data={data} />
				<WeeklyLines data={data} tab={tab} />
			</Stack>
		</Panel>
	);
};

const SituationTables = ({ tab }: { tab: TeamTabData }) => (
	<Grid>
		<PairedTable
			{...TEXT.driveOutcomes}
			rows={tab.driveOutcomes}
			format={pct}
		/>
		<PairedTable
			{...TEXT.startingFieldPosition}
			rows={tab.pointsByStart}
			format={points}
		/>
		<PairedTable
			{...TEXT.successByDown}
			rows={tab.successByDown}
			format={pct}
		/>
	</Grid>
);

const sackCount = (v: number) => v.toFixed(v % 1 === 0 ? 0 : 1);

const PlayerTables = ({ tab }: { tab: TeamTabData }) => (
	<Grid>
		<PlayerTable
			{...TEXT.offensiveEpa}
			value={{ label: copy.terms.epa.label, tip: metricTip("epa") }}
			bars={tab.offenseByPlayer}
			format={epa}
			goodIfPositive
		/>
		<PlayerTable
			title={TEXT.coverageEpa.title}
			tip={TEXT.coverageEpa.tip}
			value={{ label: TEXT.coverageEpa.value, tip: metricTip("epa") }}
			bars={tab.coverageByPlayer}
			format={epa}
			goodIfPositive={false}
		/>
		<PlayerTable
			title={copy.gameShared.stats.sacks}
			sub={TEXT.sacks.meta}
			value={{ label: TEXT.sacks.value }}
			bars={tab.sacksByPlayer}
			format={sackCount}
		/>
	</Grid>
);

// How the team plays week to week, then each unit against the league. Seasons before advanced tracking have no drives or valued plays, so they stop at the unit table
export const TeamTab = ({ data, tab, frame }: TabProps<TeamTabData>) =>
	frame({
		chart: <WeeklyChart data={data} tab={tab} />,
		body: (
			<>
				<UnitTable rows={tab.units} tracked={data.tracked} />
				{data.tracked ? (
					<>
						<SituationTables tab={tab} />
						<PlayerTables tab={tab} />
					</>
				) : null}
			</>
		),
	});
