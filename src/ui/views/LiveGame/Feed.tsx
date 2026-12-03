import { countText } from "../../../common/countText.ts";
import { EmptyState } from "@fne/ui";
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

type FeedGroup = {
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
	const groups: FeedGroup[] = [];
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
		<li className={`mc-play ${level} t${play.t}`}>
			<time>{formatClock(play.clock)}</time>
			<PlayIcon name={text.icon} />
			<div>
				<p className="what">{text.title}</p>
				<p className="ctx">{subText(play, teams, text.detail)}</p>
				{level === "score" ? (
					<p className="sc">{scoreLine(play, teams)}</p>
				) : null}
			</div>
			<span className="yds">{yards}</span>
		</li>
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
	<li className={`mc-play live t${play.t}`}>
		<time>{formatClock(play.clock)}</time>
		<i className="mc-live-dot" aria-hidden />
		<div>
			<p className="what">
				{latestText(entries) ?? copy.liveGame.feed.liningUp}
			</p>
			<p className="ctx">{subText(play, teams, undefined)}</p>
		</div>
		<span className="yds" />
	</li>
);

const groupMeta = (group: FeedGroup, numPeriods: number) => {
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

const resultClass = (result: DriveResult | undefined) =>
	result === undefined
		? undefined
		: SCORE_RESULTS.has(result)
			? "mc-team-ink"
			: LOSS_RESULTS.has(result)
				? "ds-loss"
				: undefined;

const GroupHead = ({
	group,
	teams,
	live,
	numPeriods,
}: {
	group: FeedGroup;
	teams: Teams;
	live: boolean;
	numPeriods: number;
}) => {
	const result = group.drive?.result;
	return (
		<summary>
			<span className="who">
				<b className="mc-team-ink">{teams[group.t].abbrev}</b>
				{group.drive
					? ` · ${fill(copy.liveGame.feed.drive, { n: group.drive.id + 1 })}`
					: ` · ${copy.liveGame.feed.kickoff}`}
			</span>
			<span className="meta">{groupMeta(group, numPeriods)}</span>
			<span className={`res ${resultClass(result) ?? ""}`}>
				{live
					? copy.liveGame.driveResults.inProgress.long
					: result
						? RESULT_SHORT[result]
						: ""}
			</span>
		</summary>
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
		<div className="mc-feed" ref={feedRef}>
			{groups.map((group, i) => {
				const live = i === 0 && !gameOver;
				const rows = group.plays.toReversed();
				const open = rows[0] && !rows[0].closed && live ? rows[0] : undefined;
				return (
					<details
						key={group.key}
						open={live}
						className={`mc-group t${group.t}${live ? " live" : ""}`}
					>
						<GroupHead
							group={group}
							teams={teams}
							live={live}
							numPeriods={numPeriods}
						/>
						<ol>
							{open ? (
								<LiveRow play={open} entries={entries} teams={teams} />
							) : null}
							{rows
								.filter((p) => p !== open)
								.map((play) => (
									<PlayRow key={play.id} play={play} teams={teams} />
								))}
						</ol>
					</details>
				);
			})}
		</div>
	);
};

export const feedQuarter = (plays: readonly Play[], numPeriods: number) => {
	const last = plays.at(-1);
	return last ? quarterName(last.quarter, numPeriods) : undefined;
};
