import * as THREE from "three";
import { dressTeams, type ViewTeam } from "./kits.ts";
import { loadPlayerAsset } from "./skinned/asset.ts";
import { SkinnedRig } from "./skinned/rig.ts";
import type { AnimContext, AnimEntity } from "./types.ts";

export type Sitter = {
	team: ViewTeam;
	num: number;
	last: string;
	pos: string;
	// Which way the shoulders are turned, in radians from facing the viewer
	turn: number;
};

const SIZE = 720;
// Yards: the middle of the frame sits at the face mask, close enough to cut at the numbers
const HEAD = 1.74;
const DISTANCE = 2.75;
const FOV = 28;
const STILL: AnimContext = {
	qbHold: null,
	look: null,
	ballY: 0,
	players: [],
	ballEta: null,
};

const standing = (turn: number): AnimEntity => ({
	x: 0,
	z: 0,
	vx: 0,
	vz: 0,
	face: Math.PI / 2 - turn,
	anim: "auto",
	animT: 0,
	down: false,
	hasBall: false,
	slot: 0,
	team: 0,
});

const lights = (scene: THREE.Scene, rim: string) => {
	scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1420, 1.5));
	const key = new THREE.DirectionalLight(0xffffff, 2.6);
	key.position.set(1.5, 3, 3);
	const back = new THREE.DirectionalLight(rim, 5);
	back.position.set(-2, 2.5, -2);
	scene.add(key, back);
};

const studio = () => {
	const canvas = document.createElement("canvas");
	const renderer = new THREE.WebGLRenderer({
		canvas,
		alpha: true,
		antialias: true,
		preserveDrawingBuffer: true,
	});
	renderer.setSize(SIZE, SIZE, false);
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 20);
	camera.position.set(0, HEAD + 0.12, DISTANCE);
	camera.lookAt(0, HEAD, 0);
	return { canvas, renderer, camera };
};

// One still of a player in each team's kit, for the screens that introduce a matchup
export const renderPortraits = async (
	modelUrl: string,
	sitters: readonly [Sitter, Sitter],
) => {
	const asset = await loadPlayerAsset(modelUrl);
	// Each in the color they wear at home, which is the one people know them by
	const dressed = await Promise.all(
		sitters.map(({ team }) => dressTeams([team, team])),
	);
	const { canvas, renderer, camera } = studio();
	const shots = sitters.map(({ team, turn, ...info }, i) => {
		const scene = new THREE.Scene();
		lights(scene, team.colors[1] ?? "#ffffff");
		const rig = new SkinnedRig(scene, asset, i);
		rig.setLook(dressed[i]!.looks[0]);
		rig.setInfo(info);
		rig.update(standing(turn), 1, 0, STILL);
		renderer.render(scene, camera);
		return canvas.toDataURL("image/png");
	});
	renderer.dispose();
	renderer.forceContextLoss();
	return shots as [string, string];
};
