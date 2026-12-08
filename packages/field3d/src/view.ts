import * as THREE from "three";
import {
	createCamera,
	type CameraId,
	type Focus,
	type Shot,
} from "./camera.ts";
import { createControls } from "./controls.ts";
import { resize } from "./core/resize.ts";
import { dressTeams, type ViewTeam } from "./kits.ts";
import { createLines, type ViewLines } from "./lines.ts";
import { createStadiumScene } from "./scene.ts";
import { createTags } from "./tags.ts";
import { skinnedScale } from "./skinned/animator.tuning.ts";
import { loadPlayerAsset } from "./skinned/asset.ts";
import { clearSkinnedJerseys } from "./skinned/materials.ts";
import { SkinnedRig } from "./skinned/rig.ts";
import { createBall, type BallPose } from "./stadium/ball.ts";
import type { AnimContext, AnimEntity } from "./types.ts";

const PLAYERS = 22;
const MIN_DT = 0.0001;
const SECOND_MS = 1000;

export type ViewFrame = {
	// The offense's eleven first, quarterback first among them
	players: readonly AnimEntity[];
	ball: BallPose;
	carrier: number;
	land: { x: number; z: number } | undefined;
	pass: boolean;
	direction: 1 | -1;
	lines?: ViewLines;
	// The places of the players whose names are shown
	tags?: readonly number[];
	// Which way the camera faces, when not the way the offense is going
	eye?: 1 | -1;
	// A kick, which the close cameras take from their own spot
	shot?: Shot;
};

export type ViewLineup = readonly {
	team: 0 | 1;
	num: number;
	last: string;
	pos: string;
}[];

export type MatchViewOptions = {
	modelUrl: string;
	teams: readonly [ViewTeam, ViewTeam];
};

const secondsToLand = ({ ball, land }: ViewFrame) => {
	const speed = Math.hypot(ball.vx, ball.vz);
	return land && ball.state === "air" && speed > 0
		? Math.hypot(land.x - ball.x, land.z - ball.z) / speed
		: null;
};

const contextOf = (frame: ViewFrame): AnimContext => {
	const quarterback = frame.players[0]!;
	return {
		qbHold: frame.pass && quarterback.hasBall ? quarterback : null,
		look: frame.ball.state === "air" ? frame.ball : null,
		ballY: frame.ball.y,
		players: frame.players,
		ballEta: secondsToLand(frame),
	};
};

type Dressed = Awaited<ReturnType<typeof dressTeams>>;

const createActors = async (
	scene: THREE.Scene,
	modelUrl: string,
	{ looks }: Dressed,
) => {
	const asset = await loadPlayerAsset(modelUrl);
	const rigs = Array.from(
		{ length: PLAYERS },
		(_, i) => new SkinnedRig(scene, asset, i),
	);
	// Nobody stands on the field until there is a snap to show
	const shown = (visible: boolean) => {
		for (const rig of rigs) {
			rig.root.visible = visible;
		}
	};
	shown(false);
	const material = new THREE.MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.82,
		envMapIntensity: 0.4,
	});
	const ball = createBall(scene, material, skinnedScale.ballSize);
	ball.group.visible = false;
	const place = (frame: ViewFrame, lineup: ViewLineup, dt: number) => {
		shown(true);
		ball.group.visible = true;
		const context = contextOf(frame);
		const now = performance.now() / SECOND_MS;
		rigs.forEach((rig, i) => {
			const { team, ...info } = lineup[i]!;
			rig.setLook(looks[team]);
			rig.setInfo(info);
			rig.update(frame.players[i]!, Math.max(dt, MIN_DT), now, context);
		});
		const holder = frame.players[frame.carrier] ?? null;
		const rig = rigs[frame.carrier] ?? null;
		ball.place(frame.ball, holder, rig, frame.pass, frame.direction, dt);
	};
	return { place };
};

// What the camera keeps its eye on: the ball, except at a kick at goal, which it watches from the spot
const subject = ({ ball, shot, lines }: ViewFrame) =>
	shot === "place"
		? { x: lines?.scrimmage ?? ball.x, z: 0 }
		: { x: ball.x, z: ball.z };

// Draws a match in 3D. Nothing here decides anything, it only shows the frame it is given
export const createMatchView = async (
	canvas: HTMLCanvasElement,
	{ modelUrl, teams }: MatchViewOptions,
) => {
	const dressed = await dressTeams(teams);
	const stadium = createStadiumScene(canvas, dressed);
	const { renderer, world, crowd } = stadium;
	const actors = await createActors(world.scene, modelUrl, dressed);
	const controls = createControls(canvas);
	const camera = createCamera(world, controls.angle);
	const tags = createTags(
		world.scene,
		teams.map((team) => team.colors[0] ?? "#333333"),
	);
	const paintLines = createLines(world.scene);
	const size = { width: 0, height: 0 };
	const fit = () => {
		const { clientWidth: width, clientHeight: height } = canvas;
		if (width !== size.width || height !== size.height) {
			Object.assign(size, { width, height });
			resize(renderer, camera.camera, canvas);
		}
	};
	const draw = (focus: Focus, dt: number) => {
		camera.follow(focus, dt);
		stadium.clearGoalposts(camera.camera.position.x);
		crowd.animate(performance.now() / SECOND_MS, 0);
		renderer.render(world.scene, camera.camera);
	};
	return {
		show: (frame: ViewFrame, lineup: ViewLineup, dt: number) => {
			fit();
			actors.place(frame, lineup, dt);
			paintLines(frame.lines);
			tags.update(frame.tags ?? [], frame.players, lineup, camera.camera.fov);
			const direction = frame.eye ?? frame.direction;
			draw({ ...subject(frame), direction, shot: frame.shot }, dt);
		},
		// The empty field, before the first snap
		rest: (dt: number) => {
			fit();
			draw({ x: 0, z: 0, direction: 1 }, dt);
		},
		setCamera: (id: CameraId) => {
			controls.reset();
			camera.use(id);
		},
		setWheel: (on: boolean) => controls.setWheel(on),
		dispose: () => {
			controls.detach();
			tags.dispose();
			clearSkinnedJerseys();
			renderer.dispose();
			renderer.forceContextLoss();
		},
	};
};

export type MatchView = Awaited<ReturnType<typeof createMatchView>>;
