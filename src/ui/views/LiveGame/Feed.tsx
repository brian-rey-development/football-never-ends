import { countText } from "../../../common/countText.ts";
import {
	EmptyState,
	FeedGroup,
	FeedGroupHead,
	FeedList,
	FeedLivePlay,
	FeedPlay,
	type FeedResultTone,
} from "@fne/ui";
import type { RefObject } from "react";
import { formatClock } from "../../../common/formatClock.ts";
import type { TeamNum } from "@fne/football";
import type { LiveGameEntry } from "../../util/LiveGamePlaybackBase.ts";
import type { Drive, DriveResult, Play } from "../../util/matchCenter/index.ts";
import { describePlay, levelOf, playYards } from "./feedText.ts";
import { PlayIcon } from "./icons.tsx";
import {
	duration,
	periodLabel,
	RESULT_SHORT,
	situationText,
	type TeamLabel,
} from "./format.ts";
import { copy, fill } from "../../copy.ts";

export type FeedEntry = LiveGameEntry & { key: number };

type Teams = readonly [TeamLabel, TeamLabel];

type Possession = {
	key: string;
	t: TeamNum;
	drive: Drive | undefined;
	plays: Play[];
};

const SCORE_RESULTS: ReadonlySet<DriveResult> = new Set([
	"Touchdown",
	"Field goal",
]);
const LOSS_RESULTS: ReadonlySet<DriveResult> = new Set([
	"Interception",
	"Fumble",
	"Safety",
]);
const ORDINALS = copy.gameShared.ordinals;

const driveIndex = (drives: readonly Drive[]) => {
	const index = new Map<number, Drive>();
	for (const drive of drives) {
		for (const id of drive.playIds) {
			index.set(id, drive);
		}
	}
	return index;
};

const visible = (play: Play) => play.kind !== "other" || !play.closed;

// A kickoff opens the possession that follows it, and a conversion try closes the drive that scored
const feedGroups = (plays: readonly Play[], drives: readonly Drive[]) => {
	const index = driveIndex(drives);
	const groups: Possession[] = [];
	let kickoffs: Play[] = [];
	for (const play of plays.filter(visible)) {
		const drive = index.get(play.id);
		const last = groups.at(-1);
		if (drive && last?.drive === drive) {
			last.plays.push(play);
		} else if (drive) {
			groups.push({
				key: `d${drive.id}`,
				t: drive.t,
				drive,
				plays: [...kickoffs, play],
			});
			kickoffs = [];
		} else if (play.kind === "kickoff" || !last) {
			kickoffs.push(play);
		} else {
			last.plays.push(play);
		}
	}
	const pending = kickoffs[0];
	return pending
		? [
				...groups,
				{
					key: `k${pending.id}`,
					t: pending.t,
					drive: undefined,
					plays: kickoffs,
				},
			]
		: groups;
};

const scoreLine = (play: Play, teams: Teams) => {
	const after = [
		play.scoreBefore[0] + play.points[0],
		play.scoreBefore[1] + play.points[1],
	];
	return `${teams[1].abbrev} ${after[1]} · ${after[0]} ${teams[0].abbrev}`;
};

const subText = (play: Play, teams: Teams, extra: string | undefined) => {
	const situation =
		play.kind === "kickoff" || play.kind === "conversion"
			? undefined
			: situationText(play, teams);
	const flag =
		play.kind !== "penalty" && play.penalty
			? fill(copy.liveGame.play.flag, {
					name: play.penalty.name.toLowerCase(),
					status: play.penalty.accepted
						? copy.liveGame.play.accepted
						: copy.liveGame.play.declined,
				})
			: undefined;
	return [extra, situation, flag].filter(Boolean).join(" · ");
};

const PlayRow = ({ play, teams }: { play: Play; teams: Teams }) => {
	const text = describePlay(play, teams);
	if (!text) {
		return null;
	}
	const level = levelOf(play);
	const yards = playYards(play);
	return (
		<FeedPlay
			side={play.t}
			level={level}
			clock={formatClock(play.clock)}
			icon={<PlayIcon name={text.icon} />}
			title={text.title}
			context={subText(play, teams, text.detail)}
			score={level === "score" ? scoreLine(play, teams) : undefined}
			yards={yards}
		/>
	);
};

// The snap itself is logged as a formatted down and distance line, so only plain commentary is shown while the play develops
const latestText = (entries: readonly FeedEntry[]) => {
	const latest = entries.find((e) => !e.textOnly)?.text;
	return typeof latest === "string" ? latest : undefined;
};

const LiveRow = ({
	play,
	entries,
	teams,
}: {
	play: Play;
	entries: readonly FeedEntry[];
	teams: Teams;
}) => (
	<FeedLivePlay
		side={play.t}
		clock={formatClock(play.clock)}
		title={latestText(entries) ?? copy.liveGame.feed.liningUp}
		context={subText(play, teams, undefined)}
	/>
);

const groupMeta = (group: Possession, numPeriods: number) => {
	const first = group.plays[0]!;
	const drive = group.drive;
	const parts = [periodLabel(first.quarter, numPeriods)];
	if (drive) {
		parts.push(
			countText(drive.plays, copy.gameShared.units.play),
			fill(copy.liveGame.play.yardsShort, { n: drive.yards }),
			duration(drive.seconds),
		);
	}
	return parts.join(" · ");
};

const resultTone = (
	result: DriveResult | undefined,
): FeedResultTone | undefined =>
	result === undefined
		? undefined
		: SCORE_RESULTS.has(result)
			? "team"
			: LOSS_RESULTS.has(result)
				? "loss"
				: undefined;

const GroupHead = ({
	group,
	teams,
	live,
	numPeriods,
}: {
	group: Possession;
	teams: Teams;
	live: boolean;
	numPeriods: number;
}) => {
	const result = group.drive?.result;
	return (
		<FeedGroupHead
			team={teams[group.t].abbrev}
			drive={
				group.drive
					? ` · ${fill(copy.liveGame.feed.drive, { n: group.drive.id + 1 })}`
					: ` · ${copy.liveGame.feed.kickoff}`
			}
			meta={groupMeta(group, numPeriods)}
			result={
				live
					? copy.liveGame.driveResults.inProgress.long
					: result
						? RESULT_SHORT[result]
						: ""
			}
			resultTone={resultTone(result)}
		/>
	);
};

const quarterName = (quarter: number, numPeriods: number) =>
	quarter > numPeriods
		? fill(copy.liveGame.play.overtimeName, {
				n: quarter - numPeriods > 1 ? quarter - numPeriods : "",
			}).trim()
		: fill(copy.liveGame.play.quarterName, {
				ordinal:
					ORDINALS[quarter - 1] ??
					fill(copy.gameShared.ordinalFallback, { n: quarter }),
			});

export const Feed = ({
	plays,
	drives,
	entries,
	teams,
	numPeriods,
	gameOver,
	feedRef,
}: {
	plays: readonly Play[];
	drives: readonly Drive[];
	entries: readonly FeedEntry[];
	teams: Teams;
	numPeriods: number;
	gameOver: boolean;
	feedRef: RefObject<HTMLDivElement | null>;
}) => {
	const groups = feedGroups(plays, drives).toReversed();
	if (groups.length === 0) {
		return <EmptyState>{copy.liveGame.feed.kickoffPending}</EmptyState>;
	}
	return (
		<FeedList listRef={feedRef}>
			{groups.map((group, i) => {
				const live = i === 0 && !gameOver;
				const rows = group.plays.toReversed();
				const open = rows[0] && !rows[0].closed && live ? rows[0] : undefined;
				return (
					<FeedGroup
						key={group.key}
						side={group.t}
						live={live}
						head={
							<GroupHead
								group={group}
								teams={teams}
								live={live}
								numPeriods={numPeriods}
							/>
						}
					>
						{open ? (
							<LiveRow play={open} entries={entries} teams={teams} />
						) : null}
						{rows
							.filter((p) => p !== open)
							.map((play) => (
								<PlayRow key={play.id} play={play} teams={teams} />
							))}
					</FeedGroup>
				);
			})}
		</FeedList>
	);
};

export const feedQuarter = (plays: readonly Play[], numPeriods: number) => {
	const last = plays.at(-1);
	return last ? quarterName(last.quarter, numPeriods) : undefined;
};
