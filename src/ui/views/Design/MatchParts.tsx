import {
	DownList,
	DownRow,
	DriveHistory,
	DriveRow,
	FeedGroup,
	FeedGroupHead,
	FeedList,
	FeedLivePlay,
	FeedPlay,
	FieldFrame,
	FieldLogo,
	FrontList,
	GroupingList,
	GroupingRow,
	KeyItem,
	LaneMap,
	type LaneTile,
	LastPlayCard,
	LastPlayText,
	MatchFrame,
	MatchHeading,
	MatchInfo,
	MatchKey,
	MatchModule,
	MatchNone,
	MatchTerm,
	ModuleHead,
	ModulePair,
	MomentMark,
	Panel,
	PeriodMark,
	PlayDelta,
	PlaySplitBar,
	ScoringList,
	ScoringRow,
	SwingCallout,
	TeamInk,
	ToneKey,
	ToneKeyInline,
	WinCurve,
	YardTracker,
} from "@fne/ui";
import { copy } from "../../copy.ts";

const TEXT = copy.designComponents.matchParts;

const COLORS = [
	["#002244", "#69be28"],
	["#97233f", "#000000"],
] as const;

const SharedParts = () => (
	<Panel title={TEXT.title} meta={TEXT.meta} span={6}>
		<MatchFrame colors={COLORS} embedded>
			<MatchModule side={1}>
				<ModulePair>
					<div>
						<ModuleHead title={TEXT.module}>
							<ToneKey
								items={[
									{ tone: "pass", label: TEXT.pass },
									{ tone: "run", label: TEXT.run },
								]}
							/>
						</ModuleHead>
						<p>
							<TeamInk side={0} strong>
								{TEXT.home}
							</TeamInk>{" "}
							<TeamInk side={1} strong>
								{TEXT.away}
							</TeamInk>
						</p>
					</div>
					<div>
						<MatchHeading>{TEXT.ypc}</MatchHeading>
						<MatchNone>{TEXT.none}</MatchNone>
					</div>
				</ModulePair>
				<ToneKey
					below
					title={TEXT.ypc}
					items={[
						{ tone: "loss", label: 0 },
						{ tone: "flat", label: 3 },
						{ tone: "good", label: 5 },
						{ tone: "strong", label: 8 },
					]}
				/>
				<MatchKey>
					<KeyItem kind="dot" color="var(--mc-team)">
						{TEXT.pass}
					</KeyItem>
				</MatchKey>
			</MatchModule>
		</MatchFrame>
	</Panel>
);

const LABEL = {
	x: 60,
	baseline: 30,
	anchor: "start",
	leader: [10, 24],
} as const;
const BAR = { left: 20, width: 45, back: false, start: 20 };
const TICKS = [
	{ at: 0, label: TEXT.own },
	{ at: 50, label: 50, mid: true },
	{ at: 100, label: TEXT.opp },
];
const GROUPING_SHARE = 0.25;
const TILES: LaneTile[] = [
	{
		key: "left",
		tone: "good",
		title: TEXT.laneTitle,
		value: TEXT.laneLeft,
		sub: TEXT.laneAttempts,
	},
	{
		key: "middle",
		tone: "flat",
		title: TEXT.laneTitle,
		value: TEXT.laneLeft,
		sub: TEXT.laneAttempts,
	},
	{
		key: "right",
		tone: "none",
		title: TEXT.laneTitle,
		value: TEXT.laneNone,
		sub: TEXT.laneAttempts,
	},
];

const FlowParts = () => (
	<Panel title={TEXT.flowTitle} meta={TEXT.flowMeta} span={6}>
		<MatchFrame colors={COLORS} embedded>
			<LastPlayCard side={0}>
				<LastPlayText
					heading={TEXT.lastHeading}
					team={TEXT.home}
					title={TEXT.lastTitle}
					more={TEXT.lastMore}
				/>
				<PlayDelta
					label={<MatchTerm tip={TEXT.termTip}>{TEXT.epa}</MatchTerm>}
					value={TEXT.epaValue}
					tone="win"
				/>
				<PlayDelta label={TEXT.winProb} value={TEXT.winValue} tone="loss" />
			</LastPlayCard>
			<ScoringList title={TEXT.scoringTitle}>
				<ScoringRow
					side={0}
					period={TEXT.period}
					title={TEXT.touchdown}
					extra={TEXT.extra}
					away={0}
					home={7}
				/>
				<ScoringRow
					side={1}
					period={TEXT.period}
					title={TEXT.fieldGoal}
					away={3}
					home={7}
				/>
			</ScoringList>
			<ScoringList title={TEXT.scoringTitle} empty={TEXT.noScoring} />
			<YardTracker
				ticks={TICKS}
				drive={{ side: 0, left: 20, width: 30 }}
				firstDown={60}
				ball={{ side: 0, at: 50 }}
			/>
			<FeedList>
				<FeedGroup
					side={0}
					live
					head={
						<FeedGroupHead
							team={TEXT.home}
							drive={TEXT.feedDrive}
							meta={TEXT.feedMeta}
							result={TEXT.feedResult}
							resultTone="team"
						/>
					}
				>
					<FeedLivePlay
						side={0}
						clock={TEXT.clockNow}
						title={TEXT.liningUp}
						situation={TEXT.feedContext}
					/>
					<FeedPlay
						side={0}
						level="score"
						clock={TEXT.clockEarlier}
						icon={null}
						title={TEXT.touchdown}
						context={TEXT.feedContext}
						score={TEXT.feedScore}
						yards={TEXT.feedYards}
					/>
				</FeedGroup>
				<FeedGroup
					side={1}
					live={false}
					head={
						<FeedGroupHead
							team={TEXT.away}
							drive={TEXT.feedDrive}
							meta={TEXT.feedMeta}
							result={TEXT.feedLoss}
							resultTone="loss"
						/>
					}
				>
					<FeedPlay
						side={1}
						level="routine"
						clock={TEXT.clockEarlier}
						icon={null}
						title={TEXT.feedRun}
						context={TEXT.feedContext}
						yards={TEXT.feedYards}
					/>
				</FeedGroup>
			</FeedList>
			<DriveHistory
				ticks={TICKS}
				teams={[
					{ side: 1, label: TEXT.regionAway },
					{ side: 0, label: TEXT.regionHome },
				]}
				startLabel={TEXT.start}
			>
				<DriveRow
					side={0}
					live
					touchdown
					title={TEXT.driveTitle}
					team={TEXT.home}
					plays={TEXT.driveCount}
					bar={BAR}
					result={TEXT.feedResult}
				/>
				<DriveRow
					side={1}
					live={false}
					touchdown={false}
					title={TEXT.driveTitle}
					team={TEXT.away}
					plays={TEXT.driveCount}
					bar={{ ...BAR, back: true }}
					result={TEXT.feedLoss}
				/>
			</DriveHistory>
		</MatchFrame>
	</Panel>
);

const BreakdownParts = () => (
	<Panel title={TEXT.breakdownTitle} meta={TEXT.breakdownMeta} span={6}>
		<MatchFrame colors={COLORS} embedded>
			<MatchModule side={0}>
				<LaneMap
					tiles={TILES}
					line={[TEXT.home, TEXT.away]}
					backs={{
						quarterback: TEXT.quarterback,
						runningBack: TEXT.runningBack,
					}}
				/>
				<GroupingList>
					<GroupingRow
						code="11"
						codeLabel={TEXT.grouping}
						roles={["RB", "TE", "WR"]}
						rolesLabel="RB, TE, WR"
						share={GROUPING_SHARE}
						note={TEXT.groupingNote}
						percent={TEXT.groupingPercent}
					/>
				</GroupingList>
				<ModuleHead
					title={<MatchInfo tip={TEXT.infoTip} ariaLabel={TEXT.info} />}
				>
					<ToneKeyInline
						items={[
							{ tone: "pass", label: TEXT.pass },
							{ tone: "run", label: TEXT.run },
						]}
					/>
				</ModuleHead>
				<DownList>
					<DownRow
						down={TEXT.downFirst}
						bar={<PlaySplitBar pass={3} run={1} />}
						note={TEXT.downNote}
						yards={TEXT.downYards}
					/>
				</DownList>
				<FrontList>
					<li>{TEXT.front}</li>
				</FrontList>
			</MatchModule>
			<FieldFrame legend={<KeyItem kind="dot">{TEXT.home}</KeyItem>}>
				<svg viewBox="0 0 120 40" aria-hidden>
					<FieldLogo href={TEXT.logo} x={50} y={5} size={20} />
					<WinCurve
						side={0}
						axes={
							<PeriodMark labelX={20} labelY={38} height={34}>
								{TEXT.period1}
							</PeriodMark>
						}
						area="M0,30H60V10H120V20Z"
						line="M0,30H60V10H120"
					>
						<PeriodMark startX={60} labelX={90} labelY={38} height={34}>
							{TEXT.period2}
						</PeriodMark>
						<MomentMark side={0} x={60} y={10} radius={4} label={LABEL}>
							{TEXT.moment}
						</MomentMark>
					</WinCurve>
				</svg>
			</FieldFrame>
			<SwingCallout
				title={TEXT.swingTitle}
				detail={TEXT.swingDetail}
				side={0}
				team={TEXT.home}
				change={TEXT.swingChange}
			/>
		</MatchFrame>
	</Panel>
);

export const MatchParts = () => (
	<>
		<SharedParts />
		<FlowParts />
		<BreakdownParts />
	</>
);
