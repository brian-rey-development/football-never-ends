import { useEffect, useRef, useState, type RefObject } from "react";
import type { CameraId, MatchView, ViewLineup } from "@fne/field3d";
import type { TeamNum } from "@fne/football";
import { FieldStage } from "@fne/ui";
import type { FieldTrack } from "../../../common/fieldTrack.ts";
import { copy } from "../../copy.ts";
import { linesOf, lineupOf, sceneAt } from "./scene3d.ts";
import type { LiveSnap } from "./TrackLayer.tsx";

const MODEL_URL = "/files/player.glb";
const MAX_STEP_MS = 100;

export type StageTeam = {
	abbrev: string;
	region: string;
	name: string;
	colors?: readonly string[];
	imgURL?: string;
	players: readonly Record<string, unknown>[];
};

type Teams = readonly [StageTeam, StageTeam];

type Input = {
	live: LiveSnap | undefined;
	offense: TeamNum;
	toGo: number | undefined;
	teams: Teams;
};

const viewTeam = (t: StageTeam) => ({
	abbr: t.abbrev,
	city: t.region,
	name: t.name,
	colors: t.colors ?? [],
	logoUrl: t.imgURL,
});

const useMatchView = (
	canvas: RefObject<HTMLCanvasElement | null>,
	teams: Teams,
) => {
	const [view, setView] = useState<MatchView>();
	const [failed, setFailed] = useState(false);
	const [matchup] = useState(
		() => [viewTeam(teams[0]), viewTeam(teams[1])] as const,
	);
	useEffect(() => {
		let wanted = true;
		let made: MatchView | undefined;
		const load = async () => {
			try {
				const { createMatchView } = await import("@fne/field3d");
				made = await createMatchView(canvas.current!, {
					modelUrl: MODEL_URL,
					teams: matchup,
				});
				if (wanted) {
					setView(made);
				} else {
					made.dispose();
				}
			} catch (error) {
				console.error(error);
				setFailed(true);
			}
		};
		void load();
		return () => {
			wanted = false;
			made?.dispose();
		};
	}, [canvas, matchup]);
	return { view, failed };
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

// The snap on screen, which stays on its last frame until the next one starts
const playingNow = (
	playing: Playing | undefined,
	{ live, offense, toGo, teams }: Input,
): Playing | undefined => {
	if (!live || live.index === playing?.index) {
		return playing;
	}
	return {
		index: live.index,
		track: live.track,
		offense,
		lineup: lineupOf(live.track, offense, teams),
		lines: linesOf(live.track, offense, toGo),
		elapsed: 0,
		steppedInto: live.paused,
	};
};

const useFrames = (view: MatchView | undefined, input: Input) => {
	const latest = useRef(input);
	useEffect(() => {
		latest.current = input;
	}, [input]);
	useEffect(() => {
		if (!view) {
			return undefined;
		}
		let playing: Playing | undefined;
		let previous = performance.now();
		const tick = (now: number) => {
			const step = Math.min(MAX_STEP_MS, Math.max(0, now - previous));
			previous = now;
			const { live } = latest.current;
			playing = playingNow(playing, latest.current);
			if (playing) {
				const runs = !live?.paused || playing.steppedInto;
				const gone = runs ? step / (live?.pace ?? 1) : 0;
				playing.elapsed += gone;
				const frame = sceneAt(playing.track, playing.elapsed, playing.offense);
				view.show(
					{ ...frame, lines: playing.lines },
					playing.lineup,
					gone / 1000,
				);
			} else {
				view.rest(step / 1000);
			}
			request = requestAnimationFrame(tick);
		};
		let request = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(request);
	}, [view]);
};

export const Field3d = ({ camera, ...input }: Input & { camera: CameraId }) => {
	const canvas = useRef<HTMLCanvasElement>(null);
	const { view, failed } = useMatchView(canvas, input.teams);
	useEffect(() => {
		view?.setCamera(camera);
	}, [view, camera]);
	useFrames(view, input);
	const waiting = view ? undefined : copy.liveGame.view.loading;
	return (
		<FieldStage
			ref={canvas}
			note={failed ? copy.liveGame.view.failed : waiting}
		/>
	);
};
