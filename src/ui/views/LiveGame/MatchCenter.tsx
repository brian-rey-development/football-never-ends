import { pct } from "@fne/kernel";
import { useMemo, useState, type ReactNode, type RefObject } from "react";
import { gameSpread, type TeamNum } from "@fne/football";
import { EmptyState, Panel, Scoreboard, Tabs } from "@fne/ui";
import { matchAccentVars } from "@fne/ui";
import { usePageBackground } from "@fne/ui";
import { useFocusMode } from "../../hooks/useFocusMode.ts";
import { Icon } from "@fne/ui";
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
				<div className="mc-wp-body">
					<p className={`mc-wp-now t${focus}`}>
						<b className="mc-team-ink">{pct(trend.now)}</b>
						<small>
							{wpDelta(trend.delta)} {trend.since}
						</small>
					</p>
					<WinChart
						state={state}
						teams={teams}
						focus={focus}
						numPeriods={numPeriods}
						quarterLength={quarterLength}
					/>
				</div>
			) : (
				<EmptyState>{copy.liveGame.matchCenter.startsAtKickoff}</EmptyState>
			)}
			<BiggestSwing state={state} teams={teams} numPeriods={numPeriods} />
		</Panel>
	);
};

const Broadcast = ({
	boxScore,
	state,
	controls,
}: {
	boxScore: MatchBoxScore;
	state: MatchState;
	controls: ReactNode;
}) => {
	const { teams, numPeriods } = boxScore;
	const snaps = state.plays.filter((p) => p.kind !== "other").length;
	const qbLabels = useMemo(
		() => [qbLabel(teams[0]), qbLabel(teams[1])] as const,
		[teams],
	);
	return (
		<section className="mc-surface mc-broadcast">
			<Field state={state} teams={teams} qbLabels={qbLabels} />
			<div className="mc-controls">
				{controls}
				<span className="mc-count">
					{fill(copy.liveGame.matchCenter.playCount, { n: snaps })}
					{state.current
						? ` · ${periodLabel(state.current.quarter, numPeriods)}`
						: ""}
				</span>
			</div>
			<LastPlay plays={state.plays} teams={teams} numPeriods={numPeriods} />
		</section>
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
	controls: ReactNode;
	feed: readonly FeedEntry[];
	feedRef: RefObject<HTMLDivElement | null>;
	pictures: Pictures | undefined;
	focus: TeamNum;
};

const throughText = (boxScore: MatchBoxScore, state: MatchState) =>
	boxScore.gameOver
		? copy.liveGame.matchCenter.final
		: state.current
			? fill(copy.liveGame.matchCenter.through, {
					period: periodLabel(state.current.quarter, boxScore.numPeriods),
				})
			: undefined;

const Gamecast = (props: ViewProps) => {
	const { boxScore, state, focus } = props;
	const { teams, numPeriods } = boxScore;
	const gameOver = !!boxScore.gameOver;
	return (
		<div className="mc-grid">
			<div className="mc-col side">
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
			</div>
			<div className="mc-col">
				<Broadcast
					boxScore={boxScore}
					state={state}
					controls={props.controls}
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
			</div>
			<div className="mc-col feed">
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
			</div>
		</div>
	);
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
		<section className="mc-team-view">
			<header className="mc-section-head">
				<h2>
					{teams[t].region} {teams[t].name}
				</h2>
				<TeamToggle teams={teams} t={t} onChange={setT} />
			</header>
			{children(t)}
		</section>
	);
};

const TabBody = ({ tab, ...props }: ViewProps & { tab: TabKey }) => {
	const { teams, numPeriods } = props.boxScore;
	if (tab === "gamecast") {
		return <Gamecast {...props} />;
	}
	if (tab === "box") {
		return (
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
		);
	}
	if (tab === "analytics") {
		return (
			<Analytics
				state={props.state}
				teams={teams}
				focus={props.focus}
				numPeriods={numPeriods}
				through={throughText(props.boxScore, props.state)}
			/>
		);
	}
	return (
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
	);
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

const FocusButton = ({
	focusMode,
	onClick,
}: {
	focusMode: boolean;
	onClick: () => void;
}) => {
	const { focus } = copy.liveGame.matchCenter;
	const label = focusMode ? focus.exit : focus.enter;
	return (
		<button
			type="button"
			className="mc-focus-btn"
			onClick={onClick}
			title={focusMode ? focus.exitTitle : focus.enter}
		>
			<Icon name={focusMode ? "shrink" : "expand"} />
			{label}
		</button>
	);
};

export const MatchCenter = ({
	boxScore,
	events,
	processed,
	quarterLength,
	...rest
}: {
	boxScore: MatchBoxScore;
	events: readonly MatchEvent[];
	processed: number;
	quarterLength: number;
	controls: ReactNode;
	feed: readonly FeedEntry[];
	feedRef: RefObject<HTMLDivElement | null>;
	pictures: Pictures | undefined;
}) => {
	usePageBackground();
	const { focusMode, toggleFocusMode } = useFocusMode();
	const { userTid } = useLocal(["userTid"]);
	const [tab, setTab] = useState<TabKey>("gamecast");
	const { spread, state } = useMatchState(
		boxScore,
		events,
		processed,
		quarterLength,
	);
	const { teams } = boxScore;
	const style = useMemo(
		() => matchAccentVars([teams[0].colors, teams[1].colors]),
		[teams],
	);
	const focus: TeamNum =
		teams[0].tid === userTid ? 0 : teams[1].tid === userTid ? 1 : 0;
	return (
		<div className="mc" style={style}>
			<Scoreboard
				size="hero"
				{...matchScoreboard({
					teams,
					period: boxScore.quarter,
					time: boxScore.time,
					current: state.current,
					drive: state.drives.at(-1),
					gameOver: !!boxScore.gameOver,
					context: contextText(boxScore),
					line: spread === undefined ? undefined : lineText(spread, teams),
					action: (
						<FocusButton focusMode={focusMode} onClick={toggleFocusMode} />
					),
				})}
			/>
			<Tabs
				items={TABS}
				value={tab}
				onChange={setTab}
				label={copy.liveGame.matchCenter.tabsLabel}
			/>
			<TabBody
				tab={tab}
				boxScore={boxScore}
				state={state}
				quarterLength={quarterLength}
				focus={focus}
				{...rest}
			/>
		</div>
	);
};
