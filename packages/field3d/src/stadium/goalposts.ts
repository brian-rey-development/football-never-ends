import * as THREE from "three";

// Yards: the bar stands on the end line, held from a post behind it
const END_LINE = 60;
const BAR_HEIGHT = 3.33;
const HALF_BAR = 3.085;
const UPRIGHT = 11.7;
const POST_BACK = 2;

const tube = (
	material: THREE.Material,
	radius: number,
	length: number,
	[x, y, z]: readonly [number, number, number],
) => {
	const mesh = new THREE.Mesh(
		new THREE.CylinderGeometry(radius, radius, length, 10),
		material,
	);
	mesh.position.set(x, y, z);
	mesh.castShadow = true;
	return mesh;
};

const goalpost = (material: THREE.Material, end: 1 | -1) => {
	const at = end * END_LINE;
	const post = tube(material, 0.18, BAR_HEIGHT, [
		at + end * POST_BACK,
		BAR_HEIGHT / 2,
		0,
	]);
	const neck = tube(material, 0.15, POST_BACK, [
		at + (end * POST_BACK) / 2,
		BAR_HEIGHT,
		0,
	]);
	neck.rotation.z = Math.PI / 2;
	const bar = tube(material, 0.12, HALF_BAR * 2, [at, BAR_HEIGHT, 0]);
	bar.rotation.x = Math.PI / 2;
	const uprights = [-HALF_BAR, HALF_BAR].map((z) =>
		tube(material, 0.1, UPRIGHT, [at, BAR_HEIGHT + UPRIGHT / 2, z]),
	);
	return [post, neck, bar, ...uprights];
};

// Closer to an end line than this, the camera would be looking through that goal
const HIDE_BEYOND = 52;

// Returns what to call with the camera's place along the field before drawing
export const addGoalposts = (scene: THREE.Scene) => {
	const material = new THREE.MeshLambertMaterial({ color: 0xf2c230 });
	const ends = ([1, -1] as const).map((end) => {
		const parts = goalpost(material, end);
		scene.add(...parts);
		return { end, parts };
	});
	return (cameraX: number) => {
		for (const { end, parts } of ends) {
			for (const part of parts) {
				part.visible = cameraX * end < HIDE_BEYOND;
			}
		}
	};
};
