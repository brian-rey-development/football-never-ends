import {
	AnalyticsHead,
	BallMark,
	BoardCenter,
	BoxPair,
	BoxTable,
	BroadcastControls,
	DriveText,
	DropbackBars,
	FocusButton,
	GamecastColumn,
	GamecastGrid,
	KeyValueList,
	KpiList,
	LeaderGroup,
	LeaderList,
	LineScore,
	LiveStatus,
	MatchFrame,
	MatchNotice,
	MatchSelect,
	MatchSurface,
	Panel,
	PlayerAvatar,
	PlayerCell,
	ShareBars,
	StatTable,
	TeamCompare,
	TeamViewSection,
	TimeoutDots,
	WinBody,
	WinNow,
} from "@fne/ui";
import { copy } from "../../copy.ts";

const TEXT = copy.designComponents.matchStatsParts;

const COLORS = [
	["#002244", "#69be28"],
	["#97233f", "#000000"],
] as const;

const HOME = { abbrev: TEXT.homeAbbrev };
const AWAY = { abbrev: TEXT.awayAbbrev };
const NO_OP = () => undefined;
const SHARE = 0.6;

const LINE_ROWS = [
	{
		side: 1,
		leads: false,
		region: TEXT.awayRegion,
		name: TEXT.awayName,
		periods: [3, 7, 0, 7],
		total: 17,
	},
	{
		side: 0,
		leads: true,
		region: TEXT.homeRegion,
		name: TEXT.homeName,
		periods: [7, 10, 3, 3],
		total: 23,
	},
] as const;

const COLUMNS = [
	{ key: "att", label: TEXT.attempts },
	{ key: "yds", label: TEXT.yards, lead: true },
	{ key: "td", label: TEXT.touchdowns },
] as const;

const BOX_ROWS = [
	{
		key: 1,
		href: "#",
		name: TEXT.passerName,
		pos: TEXT.passerPos,
		cells: ["18/25", 241, 2],
	},
] as const;

const PLAYER_ROW = {
	key: 2,
	lead: (
		<PlayerCell
			avatar={<PlayerAvatar />}
			href="#"
			name={TEXT.runnerName}
			pos={TEXT.runnerPos}
		/>
	),
	cells: [14, 71],
};

const OUTCOMES = [
	{ key: "complete", label: TEXT.complete },
	{ key: "incomplete", label: TEXT.incomplete },
	{ key: "sack", label: TEXT.sack },
] as const;

const DROPBACKS = [
	{
		key: 1,
		name: TEXT.passerName,
		segments: [
			{ key: "complete", count: 18, title: TEXT.outcomeTitle },
			{ key: "incomplete", count: 7, title: TEXT.incomplete },
		],
	},
] as const;

const COMPARE_GROUPS = [
	{
		title: TEXT.comparisonGroup,
		rows: [
			{
				key: "yards",
				label: TEXT.totalYards,
				values: ["312", "358"],
				leads: 0,
			},
			{
				key: "pass",
				label: TEXT.passingYards,
				values: ["241", "219"],
				leads: 1,
			},
		],
	},
] as const;

const LEADERS = [
	{
		key: 1,
		side: 0,
		avatar: <PlayerAvatar />,
		href: "#",
		name: TEXT.passerName,
		abbrev: TEXT.homeAbbrev,
		pos: TEXT.passerPos,
		detail: TEXT.passerLine,
		value: 241,
		unit: TEXT.yards,
	},
] as const;

const KPIS = [
	{ key: "yards", label: TEXT.kpiYards, value: 358, sub: TEXT.kpiPlays },
	{ key: "ypp", label: TEXT.kpiYpp, value: "5.9", sub: TEXT.kpiSuccess },
];

const Tables = () => (
	<Panel title={TEXT.tablesTitle} meta={TEXT.tablesMeta} span={6}>
		<MatchFrame colors={COLORS} embedded>
			<LineScore
				headings={TEXT.periods}
				totalLabel={TEXT.total}
				rows={LINE_ROWS}
			/>
			<BoxPair>
				<BoxTable
					side={1}
					logo={{ title: TEXT.awayName, abbrev: TEXT.awayAbbrev }}
					columns={COLUMNS}
					rows={BOX_ROWS}
					total={{ label: TEXT.teamLine, cells: ["18/25", 241, 2] }}
					none={TEXT.none}
					more={{ label: TEXT.showAll, expanded: false, onToggle: NO_OP }}
				/>
				<BoxTable
					side={0}
					logo={{ title: TEXT.homeName, abbrev: TEXT.homeAbbrev }}
					columns={COLUMNS}
					rows={[]}
					none={TEXT.none}
				/>
			</BoxPair>
			<StatTable
				players
				first={TEXT.player}
				columns={[
					{ key: "car", label: TEXT.factsCarries },
					{ key: "yds", label: TEXT.yards },
				]}
				rows={[PLAYER_ROW]}
			/>
			<ShareBars
				title={TEXT.carries}
				rows={[{ key: 1, name: TEXT.runnerName, share: SHARE, text: "60%" }]}
			/>
			<DropbackBars
				title={TEXT.dropbacks}
				outcomes={OUTCOMES}
				rows={DROPBACKS}
			/>
			<TeamCompare
				teams={[HOME, AWAY]}
				groups={COMPARE_GROUPS}
				share={{
					title: TEXT.yardShare,
					shares: [358, 312],
					labels: ["53% SEA", "ARI 47%"],
				}}
			/>
			<LeaderList>
				<LeaderGroup title={TEXT.passing} none={TEXT.none} entries={LEADERS} />
			</LeaderList>
		</MatchFrame>
	</Panel>
);

const Board = () => (
	<Panel title={TEXT.boardTitle} meta={TEXT.boardMeta} span={6}>
		<MatchFrame colors={COLORS} embedded>
			<TimeoutDots side={0} left={2} total={3} title={TEXT.timeoutsLeft} />
			<BallMark held title={TEXT.hasBall} />
			<LiveStatus>{TEXT.live}</LiveStatus>
			<BoardCenter
				heading={TEXT.quarter}
				clock={TEXT.clock}
				situation={TEXT.situation}
			/>
			<DriveText side={0}>{TEXT.driveText}</DriveText>
			<MatchNotice dismiss={TEXT.dismiss} onDismiss={NO_OP}>
				{TEXT.notice}
			</MatchNotice>
			<AnalyticsHead title={TEXT.headTitle} subtitle={TEXT.headSubtitle}>
				<MatchSelect
					label={TEXT.period}
					value="all"
					options={[
						["all", TEXT.periodAll],
						["first", TEXT.periodFirst],
					]}
					onChange={NO_OP}
				/>
			</AnalyticsHead>
			<MatchSurface kind="snapshot" side={0} label={TEXT.snapshot}>
				<KpiList items={KPIS} size="lg" />
				<KeyValueList items={KPIS} />
			</MatchSurface>
			<MatchSurface kind="broadcast">{TEXT.surface}</MatchSurface>
			<BroadcastControls
				controls={
					<>
						<FocusButton
							label={TEXT.focusEnter}
							title={TEXT.focusEnter}
							active={false}
							onClick={NO_OP}
						/>
						<FocusButton
							label={TEXT.focusExit}
							title={TEXT.focusExit}
							active
							onClick={NO_OP}
						/>
					</>
				}
				count={TEXT.controlsCount}
			/>
			<GamecastGrid>
				<GamecastColumn kind="side">
					<WinBody>
						<WinNow side={0} value={TEXT.winNow} change={TEXT.winChange} />
					</WinBody>
				</GamecastColumn>
			</GamecastGrid>
			<TeamViewSection title={TEXT.teamViewTitle} toggle={null}>
				{TEXT.snapshot}
			</TeamViewSection>
		</MatchFrame>
	</Panel>
);

export const MatchStatsParts = () => (
	<>
		<Tables />
		<Board />
	</>
);
