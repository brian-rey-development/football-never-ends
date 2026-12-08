import type * as THREE from "three";

export function resize(
	renderer: THREE.WebGLRenderer,
	camera: THREE.PerspectiveCamera,
	canvas: HTMLCanvasElement,
): void {
	const w = canvas.clientWidth,
		h = canvas.clientHeight;
	if (!w || !h) {
		return;
	}
	renderer.setSize(w, h, false);
	camera.aspect = w / h;
	camera.updateProjectionMatrix();
}
