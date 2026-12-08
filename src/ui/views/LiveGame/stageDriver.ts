import type { MatchView, ViewLineup } from "@fne/field3d";
import type { TeamNum } from "@fne/football";
import { trackMs, type FieldTrack } from "../../../common/fieldTrack.ts";
import { lineupOf, openingLineup } from "./lineup.ts";
import { huddleAt, linesOf, sceneAt } from "./scene3d.ts";
import type { LiveSnap } from "./TrackLayer.tsx";

const SECOND_MS = 1000;
const PER_SIDE = 11;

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
	lift?: number;
};

type Playing = {
	index: number;
	track: FieldTrack;
	offense: TeamNum;
	lineup: ViewLineup;
	lines: ReturnType<typeof linesOf>;
	elapsed: number;
	// A snap reached with the playback already paused, by stepping, still runs
	steppedInto: boolean;
};

const started = (
	live: LiveSnap,
	{ offense, toGo, teams }: StageInput,
): Playing => ({
	index: live.index,
	track: live.track,
	offense,
	lineup: lineupOf(live.track, offense, teams),
	lines: linesOf(live.track, offense, toGo),
	elapsed: 0,
	steppedInto: live.paused,
});

// The last eleven of each side, turned around when the ball has changed hands
const lineupFor = ({ lineup, offense }: Playing, now: TeamNum): ViewLineup =>
	now === offense
		? lineup
		: [...lineup.slice(PER_SIDE), ...lineup.slice(0, PER_SIDE)];

const showSnap = (
	view: MatchView,
	playing: Playing,
	{ live }: StageInput,
	step: number,
) => {
	const runs = !live?.paused || playing.steppedInto;
	const gone = runs ? step / (live?.pace ?? 1) : 0;
	playing.elapsed += gone;
	const frame = sceneAt(playing.track, playing.elapsed, playing.offense);
	view.show(
		{ ...frame, lines: playing.lines },
		playing.lineup,
		gone / SECOND_MS,
	);
};

// Once the snap on screen has been shown, a wait for a call or a play with nothing to show gathers the teams at the new spot
const gathers = (playing: Playing, { live, waiting }: StageInput) =>
	playing.elapsed >= trackMs(playing.track) && (waiting || !live);

// Draws what the game is at, one animation frame at a time
export const createStageDriver = (view: MatchView) => {
	let playing: Playing | undefined;
	let idle = 0;
	const gather = (input: StageInput, scrimmage: number, step: number) => {
		const { offense, toGo, teams } = input;
		idle += step / SECOND_MS;
		const lineup = playing
			? lineupFor(playing, offense)
			: openingLineup(offense, teams);
		const frame = huddleAt(scrimmage, offense, idle, toGo);
		view.show(frame, lineup, step / SECOND_MS);
	};
	return (input: StageInput, step: number) => {
		const { live, scrimmage, waiting } = input;
		if (live && live.index !== playing?.index) {
			playing = started(live, input);
		}
		const between = playing ? gathers(playing, input) : waiting;
		if (between && scrimmage !== undefined) {
			gather(input, scrimmage, step);
		} else if (playing) {
			showSnap(view, playing, input, step);
		} else {
			view.rest(step / SECOND_MS);
		}
	};
};
