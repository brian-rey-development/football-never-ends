import { signed } from "@fne/kernel";
import { countText } from "../../../common/countText.ts";
import {
	EmptyState,
	FeedBreak,
	FeedGroup,
	FeedGroupHead,
	FeedList,
	FeedLivePlay,
	FeedPlay,
	type FeedResultTone,
	Segmented,
	Stack,
	useViewState,
} from "@fne/ui";
import { Fragment, type RefObject } from "react";
import { formatClock } from "../../../common/formatClock.ts";
import type { TeamNum } from "@fne/football";
import type { LiveGameEntry } from "../../util/LiveGamePlaybackBase.ts";
import type { Drive, DriveResult, Play } from "../../util/matchCenter/index.ts";
import { keptBy, tagsOfPlay, type FeedFilter } from "./feedTags.ts";
import { describePlay, levelOf, playYards } from "./feedText.ts";
import { PlayIcon } from "./icons.tsx";
import {
	duration,
	EPA_DIGITS,
	RESULT_SHORT,
	situationText,
	type TeamLabel,
} from "./format.ts";
import { copy, fill } from "../../copy.ts";

export type FeedEntry = LiveGameEntry & { key: number };

type FeedTeam = TeamLabel & { imgURL?: string; imgURLSmall?: string };

type Teams = readonly [FeedTeam, FeedTeam];

const FILTERS = ["all", "scoring", "key"] as const;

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
	return `${teams[1].abbrev} ${after[1]}-${after[0]} ${teams[0].abbrev}`;
};

const flagText = ({ kind, penalty }: Play) =>
	kind !== "penalty" && penalty
		? fill(copy.liveGame.play.flag, {
				name: penalty.name.toLowerCase(),
				status: penalty.accepted
					? copy.liveGame.play.accepted
					: copy.liveGame.play.declined,
			})
		: undefined;

const situationOf = (play: Play, teams: Teams) =>
	play.kind === "kickoff" || play.kind === "conversion"
		? undefined
		: situationText(play, teams);

const toneOf = (value: number): "gain" | "loss" | undefined =>
	value > 0 ? "gain" : value < 0 ? "loss" : undefined;

const worth = ({ epa }: Play) =>
	epa === undefined
		? undefined
		: {
				text: fill(copy.liveGame.feed.epa, { value: signed(epa, EPA_DIGITS) }),
				tone: toneOf(Number(epa.toFixed(EPA_DIGITS))),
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
			situation={situationOf(play, teams)}
			title={text.title}
			context={[text.detail, flagText(play)].filter(Boolean).join(", ")}
			tags={tagsOfPlay(play).map(({ id, tone }) => ({
				label: copy.liveGame.feed.tags[id],
				tone,
			}))}
			score={level === "score" ? scoreLine(play, teams) : undefined}
			yards={yards}
			tone={toneOf(Number(yards))}
			value={worth(play)}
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
		situation={situationOf(play, teams)}
		title={latestText(entries) ?? copy.liveGame.feed.liningUp}
	/>
);

const groupMeta = ({ drive }: Possession) =>
	drive
		? [
				countText(drive.plays, copy.gameShared.units.play),
				fill(copy.liveGame.play.yardsShort, { n: drive.yards }),
				duration(drive.seconds),
			].join(", ")
		: "";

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

const resultText = ({ drive }: Possession, live: boolean) => {
	if (live) {
		return copy.liveGame.driveResults.inProgress.long;
	}
	return drive ? RESULT_SHORT[drive.result] : "";
};

const GroupHead = ({
	group,
	teams,
	live,
}: {
	group: Possession;
	teams: Teams;
	live: boolean;
}) => {
	const { drive, t } = group;
	const team = teams[t];
	return (
		<FeedGroupHead
			team={team.abbrev}
			logo={team.imgURLSmall ?? team.imgURL}
			drive={
				drive
					? fill(copy.liveGame.feed.drive, { n: drive.id + 1 })
					: copy.liveGame.feed.kickoff
			}
			meta={groupMeta(group)}
			result={resultText(group, live)}
			resultTone={resultTone(drive?.result)}
			span={drive && { start: drive.start, end: drive.end }}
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

const quarterOf = (group: Possession) => group.plays.at(-1)!.quarter;

type FeedProps = {
	plays: readonly Play[];
	drives: readonly Drive[];
	entries: readonly FeedEntry[];
	teams: Teams;
	numPeriods: number;
	gameOver: boolean;
	feedRef: RefObject<HTMLDivElement | null>;
};

const PossessionCard = ({
	group,
	live,
	filter,
	entries,
	teams,
}: Pick<FeedProps, "entries" | "teams"> & {
	group: Possession;
	live: boolean;
	filter: FeedFilter;
}) => {
	const rows = group.plays.toReversed();
	const open = rows[0] && !rows[0].closed && live ? rows[0] : undefined;
	return (
		<FeedGroup
			side={group.t}
			live={live || filter !== "all"}
			head={<GroupHead group={group} teams={teams} live={live} />}
		>
			{open && filter === "all" ? (
				<LiveRow play={open} entries={entries} teams={teams} />
			) : null}
			{rows
				.filter((p) => p !== open && keptBy(p, filter))
				.map((play) => (
					<PlayRow key={play.id} play={play} teams={teams} />
				))}
		</FeedGroup>
	);
};

const Possessions = ({
	filter,
	feedRef,
	...props
}: FeedProps & { filter: FeedFilter }) => {
	const { numPeriods, gameOver } = props;
	const groups = feedGroups(props.plays, props.drives)
		.toReversed()
		.map((group, i) => ({ group, live: i === 0 && !gameOver }))
		.filter(({ group }) => group.plays.some((p) => keptBy(p, filter)));
	return (
		<FeedList listRef={feedRef}>
			{groups.length === 0 ? (
				<EmptyState>{copy.liveGame.feed.noneKept}</EmptyState>
			) : null}
			{groups.map(({ group, live }, i) => {
				const quarter = quarterOf(group);
				const above = groups[i - 1];
				return (
					<Fragment key={group.key}>
						{!above || quarterOf(above.group) !== quarter ? (
							<FeedBreak>{quarterName(quarter, numPeriods)}</FeedBreak>
						) : null}
						<PossessionCard
							{...props}
							group={group}
							live={live}
							filter={filter}
						/>
					</Fragment>
				);
			})}
		</FeedList>
	);
};

export const Feed = (props: FeedProps) => {
	const [filter, setFilter] = useViewState<FeedFilter>("feedFilter", "all");
	if (feedGroups(props.plays, props.drives).length === 0) {
		return <EmptyState>{copy.liveGame.feed.kickoffPending}</EmptyState>;
	}
	return (
		<Stack gap="sm">
			<Segmented
				label={copy.liveGame.feed.show}
				value={filter}
				onChange={setFilter}
				items={FILTERS.map((id) => ({
					id,
					label: copy.liveGame.feed.filters[id],
				}))}
			/>
			<Possessions {...props} filter={filter} />
		</Stack>
	);
};

export const feedQuarter = (plays: readonly Play[], numPeriods: number) => {
	const last = plays.at(-1);
	return last ? quarterName(last.quarter, numPeriods) : undefined;
};
