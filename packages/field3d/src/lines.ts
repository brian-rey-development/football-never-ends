import * as THREE from "three";
import { HW } from "./sim.ts";

export type ViewLines = { scrimmage: number; firstDown: number | undefined };

const WIDTH_YARDS = 0.28;
const LIFT = 0.03;

const stripe = (scene: THREE.Scene, color: number) => {
	const mesh = new THREE.Mesh(
		new THREE.PlaneGeometry(WIDTH_YARDS, HW * 2),
		new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }),
	);
	mesh.rotation.x = -Math.PI / 2;
	mesh.position.y = LIFT;
	mesh.visible = false;
	scene.add(mesh);
	return mesh;
};

// The line of scrimmage and the line to gain, painted over the grass as a broadcast does
export const createLines = (scene: THREE.Scene) => {
	const scrimmage = stripe(scene, 0x2f7de0);
	const firstDown = stripe(scene, 0xf5c518);
	const put = (line: THREE.Mesh, x: number | undefined) => {
		line.visible = x !== undefined;
		line.position.x = x ?? 0;
	};
	return (lines: ViewLines | undefined) => {
		put(scrimmage, lines?.scrimmage);
		put(firstDown, lines?.firstDown);
	};
};
