import { navigateLeague } from "../../util/links.ts";
import { useMemo, useState } from "react";
import allowForceTie from "../../../common/allowForceTie.ts";
import {
	buildScheduleSummary,
	isGame,
	type ScheduleGame,
	type ScheduleSummary,
} from "@fne/football";
import type { Phase } from "../../../common/types/phase.ts";
import type { View } from "@fne/contract";
import { ForceWinChoice } from "../../components/ForceWinChoice.tsx";
import {
	Button,
	OverviewLayout,
	Panel,
	TeamMark,
	useViewState,
	type Span,
} from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { usePredictionSettings } from "../../hooks/usePredictionSettings.ts";
import { useLocal } from "../../util/local.ts";
import { toWorker } from "../../util/toWorker.ts";
import { ForceAll } from "./ForceAll.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { MarginBlock, RemainingBlock } from "./Charts.tsx";
import { recordText } from "./format.ts";
import { figures, phaseLine } from "./Header.tsx";
import { Timeline } from "./Timeline.tsx";
import { keyPlayersFor, MatchupBlock, type MatchupInjury } from "./Matchup.tsx";
import { ScheduleTable } from "./Table.tsx";
import { copy, fill } from "../../copy.ts";

type Upcoming = View<"schedule">["upcoming"][number];

// What the schedule summary and the next game read, so the team overview can show them from its own data
export type ScheduleData = Pick<
	View<"schedule">,
	| "tid"
	| "completed"
	| "upcoming"
	| "topPlayers"
	| "teamForms"
	| "canLiveSimFirstGame"
	| "ties"
>;

export const useSummary = (props: ScheduleData) => {
	const { season, phase } = useLocal(["season", "phase"]);
	const settings = usePredictionSettings();
	const summary = useMemo(
		() =>
			buildScheduleSummary({
				tid: props.tid,
				season,
				completed: props.completed,
				upcoming: props.upcoming,
				settings,
			}),
		[props.tid, props.completed, props.upcoming, season, settings],
	);
	return { summary, season, phase };
};

export const upcomingGames = (summary: ScheduleSummary) =>
	summary.rows.filter(isGame).filter((g) => g.result === undefined);

// Mirrors the old score boxes: a playoff game or today's first game can be watched live, any other one is simulated up to
const ActionButton = ({
	game,
	index,
	canLiveSimFirstGame,
}: {
	game: Upcoming;
	index: number;
	canLiveSimFirstGame: boolean;
}) => {
	const { gameSimInProgress } = useLocal(["gameSimInProgress"]);
	const watch =
		!!game.teams[0].playoffs || (canLiveSimFirstGame && index === 0);
	return (
		<Button
			variant="primary"
			busy={gameSimInProgress}
			onClick={() =>
				toWorker("actions", watch ? "liveGame" : "simToGame", game.gid)
			}
		>
			{watch ? copy.schedule.actions.watch : copy.schedule.actions.sim}
		</Button>
	);
};

const allowTieFor = (
	props: ScheduleData,
	raw: ScheduleData["upcoming"][number],
	phase: Phase,
) =>
	allowForceTie({
		homeTid: raw.teams[0].tid,
		awayTid: raw.teams[1].tid,
		phase,
		ties: props.ties,
	});

export const Matchup = ({
	props,
	summary,
	game,
	forceWinKey,
	span,
	injuries,
}: {
	props: ScheduleData;
	summary: ScheduleSummary;
	game: ScheduleGame;
	forceWinKey: number;
	span?: Span;
	injuries?: MatchupInjury[];
}) => {
	const { godMode, phase, teamInfoCache } = useLocal([
		"godMode",
		"phase",
		"teamInfoCache",
	]);
	const index = props.upcoming.findIndex((g) => g.gid === game.gid);
	const raw = props.upcoming[index];
	if (!raw) {
		return null;
	}
	const allowTie = allowTieFor(props, raw, phase);
	return (
		<MatchupBlock
			game={game}
			isNext={upcomingGames(summary)[0]?.gid === game.gid}
			tid={props.tid}
			self={teamInfoCache[props.tid]}
			opp={teamInfoCache[game.oppTid]}
			selfRecord={recordText(summary.record)}
			forms={{
				self: props.teamForms[props.tid],
				opp: props.teamForms[game.oppTid],
			}}
			keyPlayers={keyPlayersFor(props.topPlayers, game.oppTid, game.gid)}
			injuries={injuries}
			span={span}
			action={
				<ActionButton
					game={raw}
					index={index}
					canLiveSimFirstGame={props.canLiveSimFirstGame}
				/>
			}
			godMode={
				godMode ? (
					<ForceWinChoice key={forceWinKey} allowTie={allowTie} game={raw} />
				) : null
			}
		/>
	);
};

const HeaderActions = ({
	props,
	onForced,
}: {
	props: ScheduleData;
	onForced: () => void;
}) => {
	const { godMode } = useLocal(["godMode"]);
	return (
		<>
			{godMode ? (
				<ForceAll tid={props.tid} ties={props.ties} onForced={onForced} />
			) : null}
			<TeamSelect
				value={props.tid}
				onChange={(_, slug) => navigateLeague(["schedule", slug])}
			/>
		</>
	);
};

// Overview: how the season is going in four figures, the games still to play beside the matchup that comes next. A game picked in the table or on the season line becomes the matchup
const Schedule = (props: View<"schedule">) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const { summary, season, phase } = useSummary(props);
	const [picked, setPicked] = useViewState<number | undefined>(
		"picked",
		undefined,
	);
	const [forceWinKey, setForceWinKey] = useState(0);
	const ahead = upcomingGames(summary);
	const selected = ahead.find((g) => g.gid === picked) ?? ahead[0];
	const team = teamInfoCache[props.tid];
	return (
		<OverviewLayout
			header={{
				title: copy.schedule.title,
				context: fill(copy.schedule.header.context, {
					team: team ? `${team.region} ${team.name}` : "",
					phase: phaseLine(summary, season, phase),
				}),
				media: team ? (
					<TeamMark team={{ ...team, color: team.colors?.[0] }} size="lg" />
				) : undefined,
				actions: (
					<HeaderActions
						props={props}
						onForced={() => setForceWinKey((key) => key + 1)}
					/>
				),
				accent: teamAccentVars(team?.colors ?? []),
			}}
			figures={figures(summary)}
			main={
				<>
					{summary.rows.length > 0 ? (
						<Panel title={copy.schedule.timeline.title}>
							<Timeline
								rows={summary.rows}
								tid={props.tid}
								teams={teamInfoCache}
								selectedGid={selected?.gid}
								nextGid={ahead[0]?.gid}
								onSelect={setPicked}
							/>
						</Panel>
					) : null}
					<ScheduleTable
						rows={summary.rows}
						tid={props.tid}
						teams={teamInfoCache}
						selectedGid={selected?.gid}
						onSelect={setPicked}
						onSimTo={(gid) => toWorker("actions", "simToGame", gid)}
					/>
				</>
			}
			side={
				<>
					{selected ? (
						<Matchup
							props={props}
							summary={summary}
							game={selected}
							forceWinKey={forceWinKey}
						/>
					) : null}
					<RemainingBlock summary={summary} teams={teamInfoCache} />
					<MarginBlock summary={summary} teams={teamInfoCache} />
				</>
			}
		/>
	);
};

export default Schedule;
