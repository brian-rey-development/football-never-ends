import useTitleBar from "../../hooks/useTitleBar.tsx";
import { DAILY_SCHEDULE } from "../../../common/constants.ts";
import { navigateLeague, teamUrl } from "../../util/links.ts";
import allowForceTie from "../../../common/allowForceTie.ts";
import { isTradeDeadline } from "@fne/football";
import type { Phase } from "../../../common/types/phase.ts";
import {
	Button,
	Cluster,
	Table,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	Select,
	SplitBar,
	TeamLabel,
	type Column,
	VisuallyHidden,
	Text,
} from "@fne/ui";
import { ForceWinChoice } from "../../components/ForceWinChoice.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { usePredictionSettings } from "../../hooks/usePredictionSettings.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo, type TeamInfo } from "../../util/teamMark.ts";
import { toWorker } from "../../util/toWorker.ts";
import { percentText, recordText } from "../Schedule/format.ts";
import {
	finalText,
	isEvent,
	isPlayoffWeek,
	neighborDays,
	pickFor,
	userFirst,
	type CompletedGame,
	type DayView,
	type UpcomingGame,
	type Pick,
} from "./model.ts";
import { copy, fill } from "../../copy.ts";

type Side = {
	tid: number;
	won?: number;
	lost?: number;
	tied?: number;
	branding?: {
		region: string;
		name: string;
		abbrev: string;
		imgURL?: string;
		imgURLSmall?: string;
	};
};

const goTo = (
	season: number,
	day: number | undefined,
	cid: number | undefined,
) =>
	navigateLeague(
		day === undefined
			? ["daily_schedule", season]
			: ["daily_schedule", season, day, cid ?? "all"],
	);

const abbrevOf = (teams: readonly TeamInfo[], tid: number) =>
	teams[tid]?.abbrev ?? "";

const TeamCell = ({
	t,
	teams,
	season,
}: {
	t: Side;
	teams: readonly TeamInfo[];
	season: number;
}) => {
	const info = teams[t.tid];
	const brand = t.branding ?? info;
	const abbrev = brand?.abbrev ?? "";
	return (
		<Cluster>
			<TeamLabel
				team={{ ...markOfInfo(info), ...(t.branding ?? {}), abbrev }}
				name={brand ? `${brand.region} ${brand.name}` : abbrev}
				href={teamUrl("roster", t.tid, season)}
			/>
			{t.won === undefined ? null : (
				<Text tone="muted">
					{recordText({ won: t.won, lost: t.lost ?? 0, tied: t.tied ?? 0 })}
				</Text>
			)}
		</Cluster>
	);
};

const sideColumn = <G extends { teams: readonly [Side, Side] }>(
	side: 0 | 1,
	teams: readonly TeamInfo[],
	season: number,
): Column<G> => ({
	key: side === 0 ? "home" : "away",
	label: side === 0 ? copy.gameShared.home : copy.gameShared.away,
	align: "left",
	cell: (g) => <TeamCell t={g.teams[side]} teams={teams} season={season} />,
});

type UpcomingCtx = {
	view: DayView;
	teams: readonly TeamInfo[];
	canPlay: boolean;
	busy: boolean;
	pick: (g: UpcomingGame) => ReturnType<typeof pickFor>;
	allowTie: (g: UpcomingGame) => boolean;
};

const PlayButtons = ({ game, busy }: { game: UpcomingGame; busy: boolean }) => (
	<Cluster>
		<Button
			disabled={busy}
			onClick={() => void toWorker("actions", "liveGame", game.gid)}
		>
			{copy.dailySchedule.watch}
		</Button>
		<Button
			disabled={busy}
			onClick={() => void toWorker("actions", "simGame", game.gid)}
		>
			{copy.dailySchedule.sim}
		</Button>
	</Cluster>
);

type OddsSide = { value: number; label: string; tone: "accent" | "grey" };

const oddsSides = (
	pick: NonNullable<Pick>,
	game: UpcomingGame,
	teams: readonly TeamInfo[],
): [OddsSide, OddsSide] => {
	const awayFavored = game.teams[1].tid === pick.favorite;
	return [
		{
			value: 1 - pick.homeProb,
			label: abbrevOf(teams, game.teams[1].tid),
			tone: awayFavored ? "accent" : "grey",
		},
		{
			value: pick.homeProb,
			label: abbrevOf(teams, game.teams[0].tid),
			tone: awayFavored ? "grey" : "accent",
		},
	];
};

const OddsFigure = ({ side }: { side: OddsSide }) => (
	<span className={side.tone === "accent" ? "ds-odds-fav" : undefined}>
		{percentText(side.value)}
	</span>
);

// Both sides' chances on one bar, so the favorite and the size of the edge read at a glance
const OddsCell = ({
	pick,
	game,
	teams,
}: {
	pick: ReturnType<typeof pickFor>;
	game: UpcomingGame;
	teams: readonly TeamInfo[];
}) => {
	if (!pick) {
		return null;
	}
	const sides = oddsSides(pick, game, teams);
	return (
		<span className="ds-odds">
			<OddsFigure side={sides[0]} />
			<SplitBar segments={sides} />
			<OddsFigure side={sides[1]} />
		</span>
	);
};

const upcomingColumns = (ctx: UpcomingCtx): Column<UpcomingGame>[] => [
	sideColumn<UpcomingGame>(1, ctx.teams, ctx.view.season),
	sideColumn<UpcomingGame>(0, ctx.teams, ctx.view.season),
	{
		key: "line",
		label: copy.dailySchedule.line,
		tip: copy.dailySchedule.lineTip,
		align: "left",
		cell: (g) => {
			const pick = ctx.pick(g);
			return pick ? `${abbrevOf(ctx.teams, pick.favorite)} ${pick.line}` : "";
		},
	},
	{
		key: "chance",
		label: copy.terms.winProbability.label,
		tip: copy.dailySchedule.chanceTip,
		align: "left",
		cell: (g) => <OddsCell pick={ctx.pick(g)} game={g} teams={ctx.teams} />,
	},
	{
		key: "actions",
		label: <VisuallyHidden>{copy.dailySchedule.actions}</VisuallyHidden>,
		cell: (g) => (
			<>
				{ctx.canPlay ? <PlayButtons game={g} busy={ctx.busy} /> : null}
				<ForceWinChoice allowTie={ctx.allowTie(g)} game={g} />
			</>
		),
	},
];

const scoreCell = (g: CompletedGame, side: 0 | 1) => {
	const pts = g.teams[side].pts;
	return g.won.tid === g.teams[side].tid && g.won.pts !== g.lost.pts ? (
		<strong>{pts}</strong>
	) : (
		pts
	);
};

const completedColumns = (
	teams: readonly TeamInfo[],
	season: number,
): Column<CompletedGame>[] => [
	sideColumn<CompletedGame>(1, teams, season),
	{
		key: "awayPts",
		label: copy.dailySchedule.points,
		cell: (g) => scoreCell(g, 1),
	},
	sideColumn<CompletedGame>(0, teams, season),
	{
		key: "homePts",
		label: copy.dailySchedule.points,
		cell: (g) => scoreCell(g, 0),
	},
	{
		key: "final",
		label: copy.terms.result.label,
		align: "left",
		cell: (g) => (
			<a
				href={helpers.leagueUrl([
					"game_log",
					`${abbrevOf(teams, g.teams[0].tid)}_${g.teams[0].tid}`,
					g.season,
					g.gid,
				])}
			>
				{finalText(g.overtimes)}
			</a>
		),
	},
];

const WeekPicker = ({ view }: { view: DayView }) => {
	const { prev, next } = neighborDays(view);
	return (
		<Cluster>
			<Button
				disabled={prev === undefined}
				onClick={() => goTo(view.season, prev, view.cid)}
			>
				{copy.dailySchedule.previous}
			</Button>
			<Select
				aria-label={copy.terms.week.label}
				value={view.day}
				onChange={(e) => goTo(view.season, Number(e.target.value), view.cid)}
			>
				{view.days.map((d) => (
					<option key={d.key} value={d.key}>
						{fill(copy.gameShared.weekNumber, { week: d.key })}
					</option>
				))}
			</Select>
			<Button
				disabled={next === undefined}
				onClick={() => goTo(view.season, next, view.cid)}
			>
				{copy.dailySchedule.next}
			</Button>
		</Cluster>
	);
};

const ConfSelect = ({ view }: { view: DayView }) =>
	view.cids.length === 0 ? null : (
		<Select
			aria-label={copy.dailySchedule.conference}
			value={view.cid ?? "all"}
			onChange={(e) =>
				goTo(
					view.season,
					view.day,
					e.target.value === "all" ? undefined : Number(e.target.value),
				)
			}
		>
			{view.cids.map((c) => (
				<option key={c.key} value={c.key}>
					{c.key === "all"
						? copy.dailySchedule.allConferences
						: String(c.label)}
				</option>
			))}
		</Select>
	);

const tieAllowed = (view: DayView, game: UpcomingGame, phase: Phase) =>
	allowForceTie({
		homeTid: game.teams[0].tid,
		awayTid: game.teams[1].tid,
		phase,
		ties: view.ties,
	});

const UpcomingPanel = ({ view }: { view: DayView }) => {
	const { userTid, teamInfoCache, gameSimInProgress, phase } = useLocal([
		"userTid",
		"teamInfoCache",
		"gameSimInProgress",
		"phase",
	]);
	const settings = usePredictionSettings();
	const deadline = view.upcoming.some((g) =>
		isTradeDeadline(g.teams[0].tid, g.teams[1].tid),
	);
	const first = view.upcoming[0];
	const ctx: UpcomingCtx = {
		view,
		teams: teamInfoCache,
		canPlay: view.isToday && !deadline,
		busy: gameSimInProgress,
		pick: (g) => pickFor(g, view.season, settings),
		allowTie: (g) => tieAllowed(view, g, phase),
	};
	return (
		<Panel
			title={copy.dailySchedule.upcoming}
			meta={deadline ? copy.dailySchedule.deadline : undefined}
			actions={
				view.isToday || !first ? null : (
					<Button
						disabled={gameSimInProgress}
						onClick={() => void toWorker("actions", "simToGame", first.gid)}
					>
						{copy.dailySchedule.simToWeek}
					</Button>
				)
			}
			flush
		>
			<Table
				columns={upcomingColumns(ctx)}
				rows={userFirst(view.upcoming, userTid)}
				rowKey={(g) => g.gid}
				isSubject={(g) => g.teams.some((t) => t.tid === userTid)}
			/>
		</Panel>
	);
};

const CompletedPanel = ({ view }: { view: DayView }) => {
	const { userTid, teamInfoCache } = useLocal(["userTid", "teamInfoCache"]);
	return (
		<Panel title={copy.dailySchedule.finalScores} flush>
			<Table
				columns={completedColumns(teamInfoCache, view.season)}
				rows={userFirst(view.completed, userTid)}
				rowKey={(g) => g.gid}
				isSubject={(g) => g.teams.some((t) => t.tid === userTid)}
			/>
		</Panel>
	);
};

// One week of the league at a glance: the lines before kickoff, the scores after, the user's game on top
const DailySchedule = (view: DayView) => {
	useTitleBar({
		title: DAILY_SCHEDULE,
		hideBar: true,
		dropdown: {
			fields: [
				{ key: "season", options: { type: "seasons" }, value: view.season },
				{
					key: "day",
					options: view.days,
					value: view.day,
					buttons: "forward",
				},
				{ key: "cid", options: view.cids, value: view.cid ?? "all" },
			],
			view: "dailySchedule",
		},
	});
	const hasUpcoming = view.upcoming.some(
		(g) => !isEvent(g) || isTradeDeadline(g.teams[0].tid, g.teams[1].tid),
	);
	const hasCompleted = view.completed.some((g) => !isEvent(g));
	return (
		<Page>
			<EntityHeader
				context={fill(
					isPlayoffWeek(view)
						? copy.dailySchedule.context.playoffs
						: copy.dailySchedule.context.season,
					{ season: view.season },
				)}
				title={
					view.days.length === 0
						? copy.schedule.title
						: fill(copy.gameShared.weekNumber, { week: view.day })
				}
				actions={
					<>
						<SeasonSelect
							value={view.season}
							onChange={(s) => goTo(s, undefined, view.cid)}
						/>
						{view.days.length > 0 ? <WeekPicker view={view} /> : null}
						<ConfSelect view={view} />
					</>
				}
			/>
			{hasUpcoming ? <UpcomingPanel view={view} /> : null}
			{hasCompleted ? <CompletedPanel view={view} /> : null}
			{hasUpcoming || hasCompleted ? null : (
				<Panel title={copy.terms.games.label}>
					<EmptyState>{copy.dailySchedule.noGames}</EmptyState>
				</Panel>
			)}
		</Page>
	);
};

export default DailySchedule;
