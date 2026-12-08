import * as THREE from "three";
import { get2d } from "./canvas.ts";
import { clamp } from "./math.ts";
import { isCoarsePointer } from "./platform.ts";
import { renderTuning } from "./render.tuning.ts";

export interface World {
	scene: THREE.Scene;
	hemi: THREE.HemisphereLight;
	sun: THREE.DirectionalLight;
	aimSun(x: number, z: number): void;
}

const SKY_W = 1024,
	SKY_H = 512;
const SUN_SNAP = 2;

function createSkyDome(): THREE.Mesh {
	const c = document.createElement("canvas");
	c.width = SKY_W;
	c.height = SKY_H;
	const x = get2d(c);
	const g = x.createLinearGradient(0, 0, 0, 512);
	g.addColorStop(0, "#4f97e2");
	g.addColorStop(0.3, "#8fc0ee");
	g.addColorStop(0.5, "#e4eff8");
	g.addColorStop(1, "#e4eff8");
	x.fillStyle = g;
	x.fillRect(0, 0, 1024, 512);
	let s = 5;
	const rnd = () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff;
		return s / 0x7fffffff;
	};
	for (let i = 0; i < 22; i++) {
		const cx = rnd() * 1024,
			cy = 150 + rnd() * 78,
			w = 40 + rnd() * 70;
		for (let k = 0; k < 7; k++) {
			const px = cx + (rnd() - 0.5) * w * 1.6,
				py = cy + (rnd() - 0.5) * w * 0.22,
				r = w * (0.25 + rnd() * 0.3);
			const gr = x.createRadialGradient(px, py, 0, px, py, r);
			gr.addColorStop(0, "rgba(255,255,255,0.85)");
			gr.addColorStop(1, "rgba(255,255,255,0)");
			x.fillStyle = gr;
			x.beginPath();
			x.ellipse(px, py, r, r * 0.55, 0, 0, 7);
			x.fill();
		}
	}
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	const dome = new THREE.Mesh(
		new THREE.SphereGeometry(900, 32, 16),
		new THREE.MeshBasicMaterial({
			map: t,
			side: THREE.BackSide,
			fog: false,
			depthWrite: false,
		}),
	);
	dome.renderOrder = -10;
	return dome;
}

function createSun(scene: THREE.Scene): THREE.DirectionalLight {
	const sun = new THREE.DirectionalLight(
		renderTuning.sunColor,
		renderTuning.sunIntensity,
	);
	scene.add(sun);
	scene.add(sun.target);
	const size = isCoarsePointer()
		? renderTuning.shadowMapSizeCoarse
		: renderTuning.shadowMapSizeFine;
	sun.castShadow = true;
	sun.shadow.mapSize.set(size, size);
	const sc = sun.shadow.camera,
		e = renderTuning.shadowHalfExtent;
	sc.left = -e;
	sc.right = e;
	sc.top = e;
	sc.bottom = -e;
	sc.near = renderTuning.shadowNear;
	sc.far = renderTuning.shadowFar;
	sun.shadow.bias = renderTuning.shadowBias;
	sun.shadow.normalBias = renderTuning.shadowNormalBias;
	return sun;
}

function createEnvironment(
	renderer: THREE.WebGLRenderer,
	scene: THREE.Scene,
): void {
	const pm = new THREE.PMREMGenerator(renderer),
		es = new THREE.Scene();
	const c = document.createElement("canvas");
	c.width = 8;
	c.height = 128;
	const x = get2d(c);
	const g = x.createLinearGradient(0, 0, 0, 128);
	g.addColorStop(0, "#9fcbf5");
	g.addColorStop(0.45, "#f4f8fc");
	g.addColorStop(0.55, "#dfe8d8");
	g.addColorStop(1, "#5d8a55");
	x.fillStyle = g;
	x.fillRect(0, 0, 8, 128);
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	es.add(
		new THREE.Mesh(
			new THREE.SphereGeometry(50, 16, 12),
			new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide }),
		),
	);
	const sunSpot = new THREE.Mesh(
		new THREE.SphereGeometry(5, 8, 8),
		new THREE.MeshBasicMaterial({ color: 0xffffff }),
	);
	sunSpot.position.set(-24, 36, 18);
	es.add(sunSpot);
	scene.environment = pm.fromScene(es, renderTuning.envBlur).texture;
	pm.dispose();
}

export function createWorld(renderer: THREE.WebGLRenderer): World {
	const scene = new THREE.Scene();
	scene.background = new THREE.Color(renderTuning.background);
	scene.fog = new THREE.Fog(
		renderTuning.fogColor,
		renderTuning.fogNear,
		renderTuning.fogFar,
	);
	scene.add(createSkyDome());
	const hemi = new THREE.HemisphereLight(
		renderTuning.hemiSkyColor,
		renderTuning.hemiGroundColor,
		renderTuning.hemiIntensity,
	);
	scene.add(hemi);
	const sun = createSun(scene);
	createEnvironment(renderer, scene);
	const aimSun = (x: number, z: number): void => {
		const sx = Math.round(x * SUN_SNAP) / SUN_SNAP,
			sz =
				Math.round(
					clamp(z, -renderTuning.sunZClamp, renderTuning.sunZClamp) * SUN_SNAP,
				) / SUN_SNAP;
		sun.target.position.set(sx, 0, sz);
		sun.position.set(
			sx + renderTuning.sunOffsetX,
			renderTuning.sunOffsetY,
			sz + renderTuning.sunOffsetZ,
		);
		sun.target.updateMatrixWorld();
	};
	return { scene, hemi, sun, aimSun };
}
