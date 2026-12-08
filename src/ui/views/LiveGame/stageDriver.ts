import type {
	MatchView,
	ViewFrame,
	ViewLineup,
	ViewPlayer,
} from "@fne/field3d";
import type { TeamNum } from "@fne/football";
import { trackMs, type FieldTrack } from "../../../common/fieldTrack.ts";
import { LINE_UP_MS } from "./fieldGame.ts";
import { lineupOf, openingLineup } from "./lineup.ts";
import { lineUpAt, tagsFor } from "./preSnap.ts";
import { huddleAt, linesOf, sceneAt } from "./scene3d.ts";
import type { LiveSnap } from "./TrackLayer.tsx";

const SECOND_MS = 1000;
const PER_SIDE = 11;
// Further than this from their spots, the teams are cut to them rather than seen sprinting there
const MAX_WALK_YARDS = 25;

export type StageTeam = {
	abbrev: string;
	region: string;
	name: string;
	colors?: readonly string[];
	imgURL?: string;
	players: readonly Record<string, unknown>[];
};

export type StageInput = {
	live: LiveSnap | undefined;
	offense: TeamNum;
	toGo: number | undefined;
	// Yards from the offense's own goal line to the ball
	scrimmage: number | undefined;
	// A coached game is waiting for the next call
	waiting: boolean;
	teams: readonly [StageTeam, StageTeam];
	// How far up the screen, as a share of its height, the action moves to clear what covers its foot
	// Whether the wheel zooms the 3D view, which only the full screen can take from the page
	zoom?: boolean;
	names?: boolean;
	// What the coach is being asked to call, while a sheet is open
	calling?: "offense" | "defense";
};

type Playing = {
	index: number;
	track: FieldTrack;
	offense: TeamNum;
	shot: LiveSnap["kick"];
	lineup: ViewLineup;
	lines: ReturnType<typeof linesOf>;
	// Below zero while the teams line up
	elapsed: number;
	from: readonly ViewPlayer[] | undefined;
	// A snap reached with the playback already paused, by stepping, still runs
	steppedInto: boolean;
};

type Shown = { players: readonly ViewPlayer[]; offense: TeamNum };

// The two elevens trade places in the list when the ball changes hands
const swapped = <T>(list: readonly T[]) => [
	...list.slice(PER_SIDE),
	...list.slice(0, PER_SIDE),
];

const walkFrom = (
	last: Shown | undefined,
	set: ViewFrame,
	offense: TeamNum,
) => {
	if (!last) {
		return undefined;
	}
	const from = last.offense === offense ? last.players : swapped(last.players);
	const far = set.players.reduce(
		(sum, to, i) => sum + Math.hypot(to.x - from[i]!.x, to.z - from[i]!.z),
		0,
	);
	return far / set.players.length > MAX_WALK_YARDS ? undefined : from;
};

const started = (
	live: LiveSnap,
	{ offense, toGo, teams }: StageInput,
	last: Shown | undefined,
): Playing => ({
	index: live.index,
	track: live.track,
	offense,
	shot: live.kick,
	lineup: lineupOf(live.track, offense, teams),
	lines: linesOf(live.track, offense, live.kick ? undefined : toGo),
	elapsed: -LINE_UP_MS,
	from: walkFrom(last, sceneAt(live.track, 0, offense), offense),
	steppedInto: live.paused,
});

// The last eleven of each side, turned around when the ball has changed hands
const lineupFor = ({ lineup, offense }: Playing, now: TeamNum): ViewLineup =>
	now === offense ? lineup : swapped(lineup);

const snapFrame = ({ track, elapsed, offense, from }: Playing) =>
	elapsed < 0
		? lineUpAt(sceneAt(track, 0, offense), from, elapsed)
		: sceneAt(track, elapsed, offense);

const showSnap = (
	view: MatchView,
	playing: Playing,
	{ live, names }: StageInput,
	step: number,
): Shown => {
	const runs = !live?.paused || playing.steppedInto;
	const gone = runs ? step / (live?.pace ?? 1) : 0;
	playing.elapsed += gone;
	const frame = snapFrame(playing);
	const tags = names
		? tagsFor(frame, playing.elapsed < 0 ? "set" : "live")
		: [];
	view.show(
		{ ...frame, lines: playing.lines, tags, shot: playing.shot },
		playing.lineup,
		gone / SECOND_MS,
	);
	return { players: frame.players, offense: playing.offense };
};

// Once the snap on screen has been shown, a wait for a call or a play with nothing to show gathers the teams at the new spot
const gathers = (playing: Playing, { live, waiting }: StageInput) =>
	playing.elapsed >= trackMs(playing.track) && (waiting || !live);

// The team the coach calls for, learned from the first sheet that asks
const coachedTeam = ({ calling, offense }: StageInput) => {
	if (!calling) {
		return undefined;
	}
	return calling === "offense" ? offense : offense === 0 ? 1 : 0;
};

type Side = { mine: TeamNum | undefined; offense: TeamNum };

// Every frame is shown facing downfield for the coach's own side
const facing = (drawn: MatchView, side: Side): MatchView => ({
	...drawn,
	show: (frame, lineup, dt) => {
		const behind = side.mine !== undefined && side.mine !== side.offense;
		const eye = behind ? (frame.direction === 1 ? -1 : 1) : frame.direction;
		drawn.show({ ...frame, eye }, lineup, dt);
	},
});

// Draws what the game is at, one animation frame at a time
export const createStageDriver = (drawn: MatchView) => {
	const side: Side = { mine: undefined, offense: 0 };
	const view = facing(drawn, side);
	let playing: Playing | undefined;
	let last: Shown | undefined;
	let idle = 0;
	const gather = (input: StageInput, scrimmage: number, step: number) => {
		const { offense, toGo, teams } = input;
		idle += step / SECOND_MS;
		const lineup = playing
			? lineupFor(playing, offense)
			: openingLineup(offense, teams);
		const frame = huddleAt(scrimmage, offense, idle, toGo);
		view.show(frame, lineup, step / SECOND_MS);
		last = { players: frame.players, offense };
	};
	return (input: StageInput, step: number) => {
		const { live, scrimmage, waiting } = input;
		if (live && live.index !== playing?.index) {
			playing = started(live, input, last);
		}
		side.mine = coachedTeam(input) ?? side.mine;
		const between = playing ? gathers(playing, input) : waiting;
		if (between && scrimmage !== undefined) {
			side.offense = input.offense;
			gather(input, scrimmage, step);
		} else if (playing) {
			side.offense = playing.offense;
			last = showSnap(view, playing, input, step);
		} else {
			view.rest(step / SECOND_MS);
		}
	};
};
