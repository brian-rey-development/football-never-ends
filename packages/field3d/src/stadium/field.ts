import * as THREE from "three";
import { HW } from "../sim.ts";
import { get2d } from "../core/canvas.ts";
import { isCoarsePointer } from "../core/platform.ts";
import { drawBadge } from "../teams/badge.ts";
import { FONT } from "../teams/font.ts";
import type { TeamIdentity } from "../teams/teams.ts";

export interface FieldHandle {
	canvas: HTMLCanvasElement;
	texture: THREE.CanvasTexture;
	mesh: THREE.Mesh;
	apron: THREE.Mesh;
	repaint(home: TeamIdentity): void;
}

const BLADES = 26_000;

// Flecks of light and shade, so the turf reads as grass and not as paint
function grain(x: CanvasRenderingContext2D, wide: number, tall: number) {
	x.globalAlpha = 0.09;
	for (let i = 0; i < BLADES; i++) {
		x.fillStyle = i % 2 ? "#000000" : "#d8f0c0";
		x.fillRect(Math.random() * wide, Math.random() * tall, 2, 4);
	}
}

function drawField(cv: HTMLCanvasElement, H: TeamIdentity): void {
	const W = cv.width,
		Hh = cv.height,
		S = W / 132,
		x = get2d(cv);
	const X = (v: number): number => (v + 66) * S,
		Z = (v: number): number => (v + 31) * S;
	x.fillStyle = "#26592b";
	x.fillRect(0, 0, W, Hh);
	for (let i = 0; i < 20; i++) {
		x.fillStyle = i % 2 ? "#3a7534" : "#31682e";
		x.fillRect(X(-50 + i * 5), Z(-HW), 5 * S + 1, 2 * HW * S);
	}
	x.fillStyle = H.p;
	x.fillRect(X(-60), Z(-HW), 10 * S, 2 * HW * S);
	x.fillRect(X(50), Z(-HW), 10 * S, 2 * HW * S);
	x.globalAlpha = 0.12;
	x.fillStyle = H.s;
	for (const ex of [-60, 50]) {
		for (let k = 0; k < 9; k++) {
			x.beginPath();
			const z0 = -HW + k * 6.6;
			x.moveTo(X(ex), Z(z0));
			x.lineTo(X(ex + 10), Z(z0 + 3.3));
			x.lineTo(X(ex + 10), Z(z0 + 5));
			x.lineTo(X(ex), Z(z0 + 1.7));
			x.fill();
		}
	}
	x.globalAlpha = 0.05;
	x.fillStyle = "#ffffff";
	for (let i = 0; i < 12; i++) {
		if (i % 2) {
			x.fillRect(
				X(-60),
				Z(-HW + i * ((2 * HW) / 12)),
				120 * S,
				((2 * HW) / 12) * S,
			);
		}
	}
	grain(x, W, Hh);
	x.globalAlpha = 1;
	x.strokeStyle = "#ffffff";
	x.lineWidth = 1.8 * S;
	x.strokeRect(X(-60.9), Z(-HW - 0.9), 121.8 * S, (2 * HW + 1.8) * S);
	x.globalAlpha = 0.9;
	x.fillStyle = H.p;
	for (const zz of [-HW - 4.6, HW + 1.9]) {
		x.fillRect(X(-25), Z(zz), 50 * S, 2.7 * S);
	}
	x.globalAlpha = 1;
	x.fillStyle = "#ffd21f";
	for (let v = -30; v < 30; v += 1.2) {
		for (const zz of [-HW - 1.95, HW + 1.85]) {
			x.fillRect(X(v), Z(zz), 0.6 * S, 0.12 * S);
		}
	}
	x.fillStyle = "#ffffff";
	const lw = Math.max(2, 0.16 * S);
	for (let v = -50; v <= 50; v += 5) {
		const w = Math.abs(v) === 50 ? lw * 1.9 : lw;
		x.fillRect(X(v) - w / 2, Z(-HW), w, 2 * HW * S);
	}
	for (let v = -49; v < 50; v++) {
		if (v % 5 === 0) {
			continue;
		}
		for (const zz of [-HW + 0.35, -3.08 - 0.35, 3.08 - 0.35, HW - 1.05]) {
			x.fillRect(X(v) - lw * 0.4, Z(zz), lw * 0.8, 0.7 * S);
		}
	}
	for (const gx of [-48, 48]) {
		x.fillRect(X(gx) - lw * 0.4, Z(-0.5), lw * 0.8, 1 * S);
	}
	x.textAlign = "center";
	x.textBaseline = "middle";
	x.font = "600 " + 3.1 * S + "px " + FONT;
	for (let v = -40; v <= 40; v += 10) {
		const n = String(50 - Math.abs(v));
		for (const side of [1, -1]) {
			x.save();
			x.translate(X(v), Z(side * 15.6));
			if (side < 0) {
				x.rotate(Math.PI);
			}
			x.fillText(n[0]!, -1.25 * S, 0);
			x.fillText(n[1]!, 1.25 * S, 0);
			if (v !== 0) {
				const dir = (v < 0 ? -1 : 1) * side;
				x.beginPath();
				x.moveTo(dir * 2.95 * S, -1.0 * S);
				x.lineTo(dir * 3.8 * S, -0.65 * S);
				x.lineTo(dir * 2.95 * S, -0.3 * S);
				x.closePath();
				x.fill();
			}
			x.restore();
		}
	}
	x.font = "700 " + 6.0 * S + "px " + FONT;
	x.save();
	x.translate(X(-55), Z(0));
	x.rotate(-Math.PI / 2);
	x.fillText(H.city, 0, 0.2 * S);
	x.restore();
	x.save();
	x.translate(X(55), Z(0));
	x.rotate(Math.PI / 2);
	x.fillText(H.name, 0, 0.2 * S);
	x.restore();
	drawBadge(x, H, X(0), Z(0), 5.4 * S, true);
	for (const v of [-25, 25]) {
		x.globalAlpha = 0.9;
		drawBadge(x, H, X(v), Z(0), 1.5 * S, true);
		x.globalAlpha = 1;
	}
	const id = x.getImageData(0, 0, W, Hh),
		d = id.data;
	let s = 7;
	for (let i = 0; i < d.length; i += 4) {
		s = (s * 1103515245 + 12345) & 0x7fffffff;
		const n = ((s >> 16) & 15) - 7.5;
		d[i]! += n;
		d[i + 1]! += n;
		d[i + 2]! += n;
	}
	x.putImageData(id, 0, 0);
}

export function createField(
	scene: THREE.Scene,
	renderer: THREE.WebGLRenderer,
): FieldHandle {
	const canvas = document.createElement("canvas");
	canvas.width = isCoarsePointer() ? 2048 : 4096;
	canvas.height = Math.round((canvas.width * 62) / 132);
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
	const mesh = new THREE.Mesh(
		new THREE.PlaneGeometry(132, 62),
		new THREE.MeshLambertMaterial({ map: texture }),
	);
	mesh.rotation.x = -Math.PI / 2;
	mesh.receiveShadow = true;
	scene.add(mesh);
	const apron = new THREE.Mesh(
		new THREE.PlaneGeometry(560, 460),
		new THREE.MeshLambertMaterial({ color: 0xc6cbcf }),
	);
	apron.rotation.x = -Math.PI / 2;
	apron.position.y = -0.04;
	apron.receiveShadow = true;
	scene.add(apron);
	return {
		canvas,
		texture,
		mesh,
		apron,
		repaint(home: TeamIdentity): void {
			drawField(canvas, home);
			texture.needsUpdate = true;
		},
	};
}
