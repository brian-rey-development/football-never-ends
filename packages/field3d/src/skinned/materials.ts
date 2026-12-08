import * as THREE from "three";
import { get2d } from "../core/canvas.ts";
import type { Look } from "../teams/look.ts";
import type { RigInfo } from "../types.ts";
import { KIT_CELLS, KIT_GRID } from "./asset.generated.ts";
import { helmetCanvas, jerseyCanvas } from "./canvases.ts";
import { paletteOf, variantOf } from "./palette.ts";

type Material = THREE.MeshStandardMaterial;

const kits = new Map<string, Material>();
const jerseys = new Map<string, Material>();
const cloths = new Map<string, Material>();
const helmets = new Map<string, Material>();

function textured(
	canvas: HTMLCanvasElement,
	roughness: number,
	metalness: number,
	env: number,
): Material {
	const map = new THREE.CanvasTexture(canvas);
	map.colorSpace = THREE.SRGBColorSpace;
	map.flipY = false;
	map.anisotropy = 4;
	return new THREE.MeshStandardMaterial({
		map,
		roughness,
		metalness,
		envMapIntensity: env,
		flatShading: true,
	});
}

function smooth(material: Material): Material {
	material.flatShading = false;
	return material;
}

function cached(
	cache: Map<string, Material>,
	key: string,
	make: () => Material,
): Material {
	const hit = cache.get(key);
	if (hit) {
		return hit;
	}
	const made = make();
	cache.set(key, made);
	return made;
}

function paletteMaterial(look: Look, info: RigInfo): Material {
	const palette = paletteOf(look, info);
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = KIT_GRID;
	const x = get2d(canvas);
	KIT_CELLS.forEach((cell, i) => {
		x.fillStyle = palette[cell];
		x.fillRect(i % KIT_GRID, Math.floor(i / KIT_GRID), 1, 1);
	});
	const material = textured(canvas, 0.72, 0, 0.45);
	const map = material.map!;
	map.magFilter = map.minFilter = THREE.NearestFilter;
	map.generateMipmaps = false;
	return material;
}

export const kitMaterial = (look: Look, info: RigInfo): Material =>
	cached(
		kits,
		[look.key, info.tone ?? 0, variantOf(info), info.pos].join(":"),
		() => paletteMaterial(look, info),
	);

/** The palette again for the stripes on the jersey, shaded smooth like the fabric around them. */
export const clothMaterial = (look: Look, info: RigInfo): Material =>
	cached(
		cloths,
		[look.key, info.tone ?? 0, variantOf(info), info.pos].join(":"),
		() => smooth(paletteMaterial(look, info)),
	);

export const skinnedJerseyMaterial = (look: Look, info: RigInfo): Material =>
	cached(jerseys, [look.key, info.num, info.last].join(":"), () =>
		smooth(textured(jerseyCanvas(look, info), 0.76, 0, 0.4)),
	);

export const skinnedHelmetMaterial = (look: Look): Material =>
	cached(helmets, look.key, () =>
		textured(helmetCanvas(look), 0.18, 0.28, 1.25),
	);

export function clearSkinnedJerseys(): void {
	jerseys.clear();
}
