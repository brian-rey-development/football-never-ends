import { pct } from "@fne/kernel";
import { useMemo, useState, type ReactNode, type RefObject } from "react";
import { CastScreen } from "./CastScreen.tsx";
import { FieldViews } from "./FieldViews.tsx";
import { gameSpread, type TeamNum } from "@fne/football";
import {
	BroadcastControls,
	Button,
	EmptyState,
	FocusButton,
	GamecastColumn,
	GamecastGrid,
	MatchSurface,
	Panel,
	Scoreboard,
	Tabs,
	TeamViewSection,
	WinBody,
	WinNow,
	useViewState,
} from "@fne/ui";
import { useFocusMode } from "../../hooks/useFocusMode.ts";
import { useLocal } from "../../util/local.ts";
import {
	deriveMatch,
	type MatchEvent,
	type MatchState,
} from "../../util/matchCenter/index.ts";
import { BoxScore } from "./BoxScore.tsx";
import { Analytics } from "./Analytics.tsx";
import { TeamToggle } from "./TeamToggle.tsx";
import { DriveChart } from "./DriveChart.tsx";
import { Feed, feedQuarter, type FeedEntry } from "./Feed.tsx";
import { Field } from "./Field.tsx";
import type { LiveSnap } from "./TrackLayer.tsx";
import {
	liveSnapAt,
	type FieldGame,
	boardPlay,
	type NextSnap,
} from "./fieldGame.ts";
import { LastPlay } from "./LastPlay.tsx";
import { GameLeaders, type LeaderPlayer, type Pictures } from "./Leaders.tsx";
import { Players } from "./Players.tsx";
import {
	lineText,
	matchScoreboard,
	type BoardTeam,
} from "./matchScoreboard.tsx";
import { ScoringSummary } from "./ScoringSummary.tsx";
import { TeamComparison } from "./TeamComparison.tsx";
import { BiggestSwing, WinChart, winTrend } from "./WinChart.tsx";
import { periodLabel, wpDelta } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const SECONDS_PER_MINUTE = 60;

export type MatchTeam = BoardTeam & {
	colors: string[];
	ovr?: number;
	ptsQtrs?: number[];
	players: LeaderPlayer[];
};

export type MatchBoxScore = {
	teams: [MatchTeam, MatchTeam];
	numPeriods: number;
	quarter: string;
	time: string;
	gameOver?: boolean;
	neutralSite?: boolean;
	day?: number;
	season?: number;
	playoffs?: boolean;
	exhibition?: boolean;
};

type Teams = readonly [MatchTeam, MatchTeam];

const useSpread = (boxScore: MatchBoxScore, quarterLength: number) => {
	const { homeCourtAdvantage } = useLocal(["homeCourtAdvantage"]);
	const [t0, t1] = boxScore.teams;
	if (t0.ovr === undefined || t1.ovr === undefined) {
		return undefined;
	}
	return gameSpread({
		homeCourtAdvantage,
		neutral: !!boxScore.neutralSite || t0.tid === -1,
		numPeriods: boxScore.numPeriods,
		ovrs: [t0.ovr, t1.ovr],
		quarterLength,
	});
};

export const contextText = (
	boxScore: Pick<MatchBoxScore, "playoffs" | "season" | "exhibition" | "day">,
) => {
	if (boxScore.playoffs) {
		return boxScore.season === undefined
			? copy.liveGame.matchCenter.context.playoffs
			: fill(copy.liveGame.matchCenter.context.seasonPlayoffs, {
					season: boxScore.season,
				});
	}
	if (boxScore.exhibition) {
		return copy.liveGame.matchCenter.context.exhibition;
	}
	return boxScore.day === undefined
		? copy.terms.regularSeason.label
		: fill(copy.liveGame.matchCenter.context.weekRegularSeason, {
				day: boxScore.day,
			});
};

const passAttempts = (p: LeaderPlayer) =>
	typeof p.pss === "number" ? p.pss : 0;

// The starter is the quarterback with the most attempts, or the first one listed before any pass
const qbLabel = (team: MatchTeam) => {
	const qb = team.players
		.filter((p) => p.pos === "QB")
		.toSorted((a, b) => passAttempts(b) - passAttempts(a))[0];
	const jersey = qb?.jerseyNumber;
	return typeof jersey === "string" && jersey !== ""
		? fill(copy.liveGame.matchCenter.qbJersey, { jersey })
		: "QB";
};

const WinBlock = ({
	state,
	teams,
	focus,
	numPeriods,
	quarterLength,
}: {
	state: MatchState;
	teams: Teams;
	focus: TeamNum;
	numPeriods: number;
	quarterLength: number;
}) => {
	const halfSeconds = (numPeriods / 2) * quarterLength * SECONDS_PER_MINUTE;
	const trend = winTrend(state, focus, halfSeconds);
	return (
		<Panel
			title={copy.terms.winProbability.label}
			tip={copy.liveGame.glossary.winProbability}
			meta={<>{teams[focus].region}</>}
		>
			{trend && state.winSeries.length > 1 ? (
				<WinBody>
					<WinNow
						side={focus}
						value={pct(trend.now)}
						change={`${wpDelta(trend.delta)} ${trend.since}`}
					/>
					<WinChart
						state={state}
						teams={teams}
						focus={focus}
						numPeriods={numPeriods}
						quarterLength={quarterLength}
					/>
				</WinBody>
			) : (
				<EmptyState>{copy.liveGame.matchCenter.startsAtKickoff}</EmptyState>
			)}
			<BiggestSwing state={state} teams={teams} numPeriods={numPeriods} />
		</Panel>
	);
};

type BroadcastProps = {
	boxScore: MatchBoxScore;
	state: MatchState;
	sheet: ReactNode;
	controls: ReactNode;
	live: LiveSnap | undefined;
	closeUp: boolean;
	// The snap about to be called, which is the one just played unless a coached game waits
	upcoming: MatchState["current"];
	onCast: () => void;
};

const useFlatField = ({ boxScore, state, live, closeUp }: BroadcastProps) => {
	const { teams } = boxScore;
	const qbLabels = useMemo(
		() => [qbLabel(teams[0]), qbLabel(teams[1])] as const,
		[teams],
	);
	return (
		<Field
			state={state}
			teams={teams}
			qbLabels={qbLabels}
			live={live}
			closeUp={closeUp}
		/>
	);
};

const stageOf = ({ boxScore, upcoming, live, sheet }: BroadcastProps) => ({
	live,
	offense: upcoming?.t ?? 0,
	toGo: upcoming?.toGo,
	scrimmage: upcoming?.scrimmage,
	waiting: sheet !== undefined,
	teams: boxScore.teams,
});

const countOf = ({ boxScore, state }: BroadcastProps) => {
	const snaps = state.plays.filter((p) => p.kind !== "other").length;
	const period = state.current
		? `, ${periodLabel(state.current.quarter, boxScore.numPeriods)}`
		: "";
	return `${fill(copy.liveGame.matchCenter.playCount, { n: snaps })}${period}`;
};

const Broadcast = (props: BroadcastProps) => {
	const { boxScore, state, sheet, controls, closeUp, onCast } = props;
	const { teams, numPeriods } = boxScore;
	const flat = useFlatField(props);
	return (
		<MatchSurface kind="broadcast">
			{closeUp ? (
				<FieldViews
					stage={stageOf(props)}
					flat={flat}
					action={<Button onClick={onCast}>{copy.liveGame.cast.open}</Button>}
				/>
			) : (
				flat
			)}
			<BroadcastControls
				sheet={sheet}
				controls={controls}
				count={countOf(props)}
			/>
			<LastPlay plays={state.plays} teams={teams} numPeriods={numPeriods} />
		</MatchSurface>
	);
};

const Flat = (props: BroadcastProps) => useFlatField(props);

// The play call covers the foot of the screen, so the teams are framed above it
const CALL_LIFT = 0.2;

const Cast = ({
	feed,
	feedRef,
	pictures,
	...props
}: BroadcastProps &
	Pick<ViewProps, "feed" | "feedRef" | "pictures"> & {
		onClose: () => void;
	}) => {
	const { boxScore, state, sheet, controls } = props;
	const { teams, numPeriods } = boxScore;
	const gameOver = !!boxScore.gameOver;
	return (
		<CastScreen
			stage={{ ...stageOf(props), lift: sheet ? CALL_LIFT : 0 }}
			flat={<Flat {...props} />}
			bug={[teams, props.upcoming, gameOver]}
			period={gameOver ? copy.liveGame.matchCenter.final : boxScore.quarter}
			clock={gameOver ? undefined : boxScore.time}
			leaders={<GameLeaders teams={teams} pictures={pictures} />}
			plays={
				<Feed
					plays={state.plays}
					drives={state.drives}
					entries={feed}
					teams={teams}
					numPeriods={numPeriods}
					gameOver={gameOver}
					feedRef={feedRef}
				/>
			}
			call={sheet}
			bar={
				<>
					<BroadcastControls controls={controls} count={countOf(props)} />
					{sheet ? null : (
						<LastPlay
							plays={state.plays}
							teams={teams}
							numPeriods={numPeriods}
						/>
					)}
				</>
			}
			onClose={props.onClose}
		/>
	);
};

type TabKey = "gamecast" | "analytics" | "players" | "box";

const TABS: { id: TabKey; label: string }[] = [
	{ id: "gamecast", label: copy.liveGame.matchCenter.tabs.gamecast },
	{ id: "analytics", label: copy.liveGame.matchCenter.tabs.analytics },
	{ id: "players", label: copy.terms.players.label },
	{ id: "box", label: copy.liveGame.matchCenter.tabs.box },
];

type ViewProps = {
	boxScore: MatchBoxScore;
	state: MatchState;
	quarterLength: number;
	sheet?: ReactNode;
	controls: ReactNode;
	feed: readonly FeedEntry[];
	feedRef: RefObject<HTMLDivElement | null>;
	pictures: Pictures | undefined;
	focus: TeamNum;
	live?: LiveSnap;
	closeUp?: boolean;
	upcoming?: MatchState["current"];
	onCast?: () => void;
};

const throughText = (boxScore: MatchBoxScore, state: MatchState) =>
	boxScore.gameOver
		? copy.liveGame.matchCenter.final
		: state.current
			? fill(copy.liveGame.matchCenter.through, {
					period: periodLabel(state.current.quarter, boxScore.numPeriods),
				})
			: undefined;

// The comparison and the leaders stand beside the field, the win probability and the drive chart, and the plays run down the right as they happen
const gamecastParts = (props: ViewProps) => {
	const { boxScore, state, focus } = props;
	const { teams, numPeriods } = boxScore;
	const gameOver = !!boxScore.gameOver;
	return {
		main: (
			<GamecastGrid>
				<GamecastColumn kind="side">
					<Panel
						title={copy.liveGame.matchCenter.panels.teamComparison}
						tip={copy.liveGame.glossary.comparison}
						meta={<>{throughText(boxScore, state)}</>}
					>
						<TeamComparison summaries={state.teams} teams={teams} />
					</Panel>
					<Panel
						title={copy.liveGame.matchCenter.panels.gameLeaders}
						tip={copy.liveGame.glossary.gameLeaders}
					>
						<GameLeaders teams={teams} pictures={props.pictures} />
					</Panel>
				</GamecastColumn>
				<GamecastColumn>
					<Broadcast
						boxScore={boxScore}
						state={state}
						sheet={props.sheet}
						controls={props.controls}
						live={props.live}
						closeUp={props.closeUp ?? false}
						upcoming={props.upcoming}
						onCast={props.onCast ?? (() => {})}
					/>
					<WinBlock
						state={state}
						teams={teams}
						focus={focus}
						numPeriods={numPeriods}
						quarterLength={props.quarterLength}
					/>
					<Panel
						title={copy.liveGame.matchCenter.panels.driveChart}
						tip={copy.liveGame.glossary.driveHistory}
						meta={<>{copy.liveGame.matchCenter.panels.driveChartMeta}</>}
					>
						<DriveChart
							drives={state.drives}
							teams={teams}
							numPeriods={numPeriods}
							gameOver={gameOver}
						/>
					</Panel>
				</GamecastColumn>
				<GamecastColumn kind="feed">
					<Panel
						title={copy.liveGame.matchCenter.panels.playByPlay}
						tip={copy.liveGame.glossary.playByPlay}
						meta={<>{feedQuarter(state.plays, numPeriods)}</>}
					>
						<Feed
							plays={state.plays}
							drives={state.drives}
							entries={props.feed}
							teams={teams}
							numPeriods={numPeriods}
							gameOver={gameOver}
							feedRef={props.feedRef}
						/>
					</Panel>
				</GamecastColumn>
			</GamecastGrid>
		),
	};
};

const TeamView = ({
	teams,
	focus,
	children,
}: {
	teams: Teams;
	focus: TeamNum;
	children: (t: TeamNum) => ReactNode;
}) => {
	const [t, setT] = useState<TeamNum>(focus);
	return (
		<TeamViewSection
			title={`${teams[t].region} ${teams[t].name}`}
			toggle={<TeamToggle teams={teams} t={t} onChange={setT} />}
		>
			{children(t)}
		</TeamViewSection>
	);
};

const tabParts = (tab: TabKey, props: ViewProps) => {
	const { teams, numPeriods } = props.boxScore;
	if (tab === "gamecast") {
		return gamecastParts(props);
	}
	if (tab === "box") {
		return {
			main: (
				<BoxScore
					teams={teams}
					numPeriods={numPeriods}
					scoring={
						<ScoringSummary
							plays={props.state.plays}
							teams={teams}
							numPeriods={numPeriods}
						/>
					}
				/>
			),
		};
	}
	if (tab === "analytics") {
		return {
			main: (
				<Analytics
					state={props.state}
					teams={teams}
					focus={props.focus}
					numPeriods={numPeriods}
					through={throughText(props.boxScore, props.state)}
				/>
			),
		};
	}
	return {
		main: (
			<TeamView teams={teams} focus={props.focus}>
				{(t) => (
					<Players
						team={teams[t]}
						t={t}
						plays={props.state.plays}
						pictures={props.pictures}
					/>
				)}
			</TeamView>
		),
	};
};

const useMatchState = (
	boxScore: MatchBoxScore,
	events: readonly MatchEvent[],
	processed: number,
	quarterLength: number,
) => {
	const spread = useSpread(boxScore, quarterLength);
	const { numPeriods } = boxScore;
	const state = useMemo(
		() =>
			deriveMatch(events.slice(0, processed), {
				numPeriods,
				quarterLength,
				spread: spread ?? 0,
			}),
		[events, processed, numPeriods, quarterLength, spread],
	);
	return { spread, state };
};

const FocusToggle = ({
	focusMode,
	onClick,
}: {
	focusMode: boolean;
	onClick: () => void;
}) => {
	const { focus } = copy.liveGame.matchCenter;
	return (
		<FocusButton
			active={focusMode}
			label={focusMode ? focus.exit : focus.enter}
			title={focusMode ? focus.exitTitle : focus.enter}
			onClick={onClick}
		/>
	);
};

export type CenterProps = {
	boxScore: MatchBoxScore;
	events: readonly MatchEvent[];
	processed: number;
	quarterLength: number;
	sheet?: ReactNode;
	controls: ReactNode;
	feed: readonly FeedEntry[];
	feedRef: RefObject<HTMLDivElement | null>;
	pictures: Pictures | undefined;
	field?: FieldGame;
	next?: NextSnap;
};

const nameOf = ({ teams }: MatchBoxScore) =>
	fill(copy.liveGame.matchCenter.title, {
		away: `${teams[1].region} ${teams[1].name}`,
		home: `${teams[0].region} ${teams[0].name}`,
	});

// Everything the match page puts in its archetype layout: the identity band with the tabs, the scoreboard, and the panels of the chosen tab
export const useMatchCenter = ({
	boxScore,
	events,
	processed,
	quarterLength,
	field,
	next,
	...rest
}: CenterProps) => {
	const { focusMode, toggleFocusMode } = useFocusMode();
	const { userTid } = useLocal(["userTid"]);
	const [tab, setTab] = useViewState<TabKey>("tab", "gamecast");
	const { spread, state } = useMatchState(
		boxScore,
		events,
		processed,
		quarterLength,
	);
	const { teams } = boxScore;
	const colors = useMemo<readonly [readonly string[], readonly string[]]>(
		() => [teams[0].colors, teams[1].colors],
		[teams],
	);
	const focus: TeamNum =
		teams[0].tid === userTid ? 0 : teams[1].tid === userTid ? 1 : 0;
	const identity = {
		context: contextText(boxScore),
		name: nameOf(boxScore),
		facts:
			spread === undefined
				? undefined
				: [
						{
							label: copy.liveGame.matchCenter.lineLabel,
							value: lineText(spread, teams),
						},
					],
		tabs: (
			<Tabs
				items={TABS}
				value={tab}
				onChange={setTab}
				label={copy.liveGame.matchCenter.tabsLabel}
			/>
		),
	};
	const board = (
		<Scoreboard
			size="hero"
			{...matchScoreboard({
				teams,
				period: boxScore.quarter,
				time: boxScore.time,
				current: boardPlay(state.current, next),
				drive: state.drives.at(-1),
				gameOver: !!boxScore.gameOver,
				context: "",
				line: undefined,
				action: <FocusToggle focusMode={focusMode} onClick={toggleFocusMode} />,
			})}
		/>
	);
	const [screen, setScreen] = useViewState<"cast" | "page">(
		"matchScreen",
		"cast",
	);
	const viewProps = {
		boxScore,
		state,
		upcoming: boardPlay(state.current, next),
		quarterLength,
		focus,
		live: liveSnapAt(field, events, processed, teams),
		closeUp: field !== undefined,
		onCast: () => setScreen("cast"),
		...rest,
	};
	// A game played on the field takes the whole screen until the coach asks for the match center
	const cast = field !== undefined && screen === "cast";
	return {
		colors,
		identity,
		board: cast ? null : board,
		...(cast
			? {
					main: (
						<Cast
							{...viewProps}
							sheet={rest.sheet}
							onClose={() => setScreen("page")}
						/>
					),
				}
			: tabParts(tab, viewProps)),
	};
};
