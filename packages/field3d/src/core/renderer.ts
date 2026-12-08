import * as THREE from "three";
import { renderTuning } from "./render.tuning.ts";

export function cappedPixelRatio(cap: number): number {
	return Math.min(window.devicePixelRatio || 1, cap);
}

export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
	const renderer = new THREE.WebGLRenderer({
		canvas,
		antialias: true,
		powerPreference: "high-performance",
	});
	renderer.setPixelRatio(cappedPixelRatio(renderTuning.pixelRatioCap));
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = renderTuning.toneMappingExposure;
	return renderer;
}
