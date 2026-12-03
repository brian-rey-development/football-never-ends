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
import { Button, Grid, GridColumn, Page, type Span } from "@fne/ui";
import { teamAccentVars } from "@fne/ui";
import { usePredictionSettings } from "../../hooks/usePredictionSettings.ts";
import { useLocal } from "../../util/local.ts";
import { toWorker } from "../../util/toWorker.ts";
import { ForceAll, useScheduleTitleBar } from "./ForceAll.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { MarginBlock, RemainingBlock } from "./Charts.tsx";
import { recordText } from "./format.ts";
import { Header } from "./Header.tsx";
import { keyPlayersFor, MatchupBlock, type MatchupInjury } from "./Matchup.tsx";
import { ScheduleTable } from "./Table.tsx";
import { copy } from "../../copy.ts";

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
			disabled={gameSimInProgress}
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

const Schedule = (props: View<"schedule">) => {
	useScheduleTitleBar(props.tid);
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const { summary, season, phase } = useSummary(props);
	const [picked, setPicked] = useState<number>();
	const [forceWinKey, setForceWinKey] = useState(0);
	const ahead = upcomingGames(summary);
	const selected = ahead.find((g) => g.gid === picked) ?? ahead[0];
	const team = teamInfoCache[props.tid];
	return (
		<Page accent={teamAccentVars(team?.colors ?? [])}>
			<Header
				summary={summary}
				team={team}
				season={season}
				phase={phase}
				tid={props.tid}
				teams={teamInfoCache}
				selectedGid={selected?.gid}
				nextGid={ahead[0]?.gid}
				onSelect={setPicked}
				actions={
					<HeaderActions
						props={props}
						onForced={() => setForceWinKey((key) => key + 1)}
					/>
				}
			/>
			<Grid>
				<ScheduleTable
					rows={summary.rows}
					tid={props.tid}
					teams={teamInfoCache}
					selectedGid={selected?.gid}
					onSelect={setPicked}
					onSimTo={(gid) => toWorker("actions", "simToGame", gid)}
				/>
				<GridColumn span={5}>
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
				</GridColumn>
			</Grid>
		</Page>
	);
};

export default Schedule;
