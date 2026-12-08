import {
	useCallback,
	useEffect,
	useRef,
	useState,
	type RefObject,
} from "react";
import type { CameraId, MatchView } from "@fne/field3d";
import { FieldStage } from "@fne/ui";
import { copy } from "../../copy.ts";
import {
	createStageDriver,
	type StageInput,
	type StageTeam,
} from "./stageDriver.ts";

const MODEL_URL = "/files/player.glb";
const MAX_STEP_MS = 100;

const viewTeam = (t: StageTeam) => ({
	abbr: t.abbrev,
	city: t.region,
	name: t.name,
	colors: t.colors ?? [],
	logoUrl: t.imgURL,
});

type Matchup = readonly [
	ReturnType<typeof viewTeam>,
	ReturnType<typeof viewTeam>,
];

// The 3D code and the player model are only fetched once a 3D view is wanted
const loadView = async (canvas: HTMLCanvasElement, teams: Matchup) => {
	const { createMatchView } = await import("@fne/field3d");
	return createMatchView(canvas, { modelUrl: MODEL_URL, teams });
};

const useMatchView = (
	canvas: RefObject<HTMLCanvasElement | null>,
	teams: StageInput["teams"],
) => {
	const [view, setView] = useState<MatchView>();
	const [failed, setFailed] = useState(false);
	const [matchup] = useState((): Matchup => [
		viewTeam(teams[0]),
		viewTeam(teams[1]),
	]);
	const fail = useCallback((error: unknown) => {
		console.error(error);
		setFailed(true);
	}, []);
	useEffect(() => {
		let wanted = true;
		const made = loadView(canvas.current!, matchup);
		made.then((next) => wanted && setView(next), fail);
		return () => {
			wanted = false;
			void made.then((old) => old.dispose()).catch(() => {});
		};
	}, [canvas, matchup, fail]);
	return { view, failed, fail };
};

const useFrames = (
	view: MatchView | undefined,
	input: StageInput,
	onFail: (error: unknown) => void,
) => {
	const latest = useRef(input);
	useEffect(() => {
		latest.current = input;
	}, [input]);
	useEffect(() => {
		if (!view) {
			return undefined;
		}
		const draw = createStageDriver(view);
		let previous = performance.now();
		const tick = (now: number) => {
			const step = Math.min(MAX_STEP_MS, Math.max(0, now - previous));
			previous = now;
			try {
				draw(latest.current, step);
				request = requestAnimationFrame(tick);
			} catch (error) {
				// Said on screen, a dead drawing loop would otherwise look like a frozen game
				onFail(error);
			}
		};
		let request = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(request);
	}, [view, onFail]);
};

export const Field3d = ({
	camera,
	...input
}: StageInput & { camera: CameraId }) => {
	const canvas = useRef<HTMLCanvasElement>(null);
	const { view, failed, fail } = useMatchView(canvas, input.teams);
	useEffect(() => {
		view?.setCamera(camera);
	}, [view, camera]);
	useEffect(() => {
		view?.setLift(input.lift ?? 0);
	}, [view, input.lift]);
	useFrames(view, input, fail);
	const loading = view ? undefined : copy.liveGame.view.loading;
	return (
		<FieldStage
			ref={canvas}
			note={failed ? copy.liveGame.view.failed : loading}
		/>
	);
};
