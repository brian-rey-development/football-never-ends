import * as THREE from "three";
import type { World } from "./core/world.ts";
import { orbit, type ViewAngle } from "./orbit.ts";

export type CameraId = "broadcast" | "close" | "coach" | "all22";

// A kick has its own place to stand: at goal, or one that sends everybody downfield
export type Shot = "place" | "deep";

type SpotId = CameraId | Shot;

// Where each camera stands from the ball in yards: how far behind it toward the offense's own goal, how high and how far to the side, and how far ahead of the ball it looks
const SPOTS: Record<
	SpotId,
	{
		fov: number;
		behind: number;
		up: number;
		side: number;
		ahead: number;
		track: number;
		// How high up it looks
		lift?: number;
	}
> = {
	broadcast: { fov: 30, behind: 0, up: 12, side: 31, ahead: 3, track: 0.5 },
	close: { fov: 30, behind: 0, up: 6, side: 19, ahead: 2, track: 0.85 },
	coach: { fov: 34, behind: 19, up: 12, side: 0, ahead: 4, track: 0.8 },
	all22: { fov: 40, behind: 22, up: 29, side: 0, ahead: 7, track: 0 },
	place: {
		fov: 42,
		behind: 24,
		up: 7,
		side: 0,
		ahead: 18,
		track: 0,
		lift: 5,
	},
	deep: { fov: 42, behind: 30, up: 21, side: 0, ahead: 9, track: 0.4 },
};

const NARROW: ReadonlySet<CameraId> = new Set(["coach", "close"]);

const NEAR = 0.5;
const FAR = 2000;
const FOLLOW_RATE = 3.5;
// Further than a camera can fall behind a deep ball, so it is a new spot and not a pan
const CUT_YARDS = 20;

export type Focus = {
	x: number;
	z: number;
	direction: 1 | -1;
	shot?: Shot;
};

export const createCamera = (
	world: Pick<World, "aimSun">,
	angle: () => ViewAngle,
) => {
	const camera = new THREE.PerspectiveCamera(SPOTS.broadcast.fov, 1, NEAR, FAR);
	const look = new THREE.Vector3();
	const goal = { position: new THREE.Vector3(), look: new THREE.Vector3() };
	// Follows the play, the viewer's own turning is added on top so a drag answers at once
	const stood = new THREE.Vector3();
	const offset = new THREE.Vector3();
	let id: CameraId = "broadcast";
	let cut = true;

	const lens = (next: number) => {
		if (camera.fov !== next) {
			camera.fov = next;
			camera.updateProjectionMatrix();
		}
	};

	const aim = ({ x, z, direction, shot }: Focus) => {
		const spot = SPOTS[shot && NARROW.has(id) ? shot : id];
		lens(spot.fov);
		const across = z * spot.track;
		goal.position.set(x - direction * spot.behind, spot.up, across + spot.side);
		goal.look.set(x + direction * spot.ahead, spot.lift ?? 0, across);
	};

	return {
		camera,
		use: (next: CameraId) => {
			id = next;
			cut = true;
			lens(SPOTS[next].fov);
		},
		follow: (focus: Focus, dt: number) => {
			aim(focus);
			cut ||= goal.look.distanceTo(look) > CUT_YARDS;
			const share = cut ? 1 : 1 - Math.exp(-dt * FOLLOW_RATE);
			cut = false;
			stood.lerp(goal.position, share);
			look.lerp(goal.look, share);
			const from = orbit(offset.subVectors(stood, look), angle());
			camera.position.set(look.x + from.x, look.y + from.y, look.z + from.z);
			camera.lookAt(look);
			world.aimSun(look.x, look.z);
		},
	};
};
