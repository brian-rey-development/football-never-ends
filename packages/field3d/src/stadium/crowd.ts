import * as THREE from "three";
import { get2d } from "../core/canvas.ts";
import { drawBadge } from "../teams/badge.ts";
import { FONT } from "../teams/font.ts";
import type { TeamIdentity } from "../teams/teams.ts";
import { stadiumTuning } from "./stadium.tuning.ts";

export interface CrowdHandle {
	crowdTex: THREE.CanvasTexture;
	crowdTex2: THREE.CanvasTexture;
	ribbonTex: THREE.CanvasTexture;
	repaintCrowd(home: TeamIdentity, away: TeamIdentity): void;
	repaintRibbon(home: TeamIdentity): void;
	animate(now: number, hype: number): void;
}

function drawCrowd(
	cv: HTMLCanvasElement,
	H: TeamIdentity,
	A: TeamIdentity,
): void {
	const x = get2d(cv);
	x.fillStyle = "#a9b2bc";
	x.fillRect(0, 0, 256, 256);
	const pal = [
		H.p,
		H.p,
		H.p,
		H.s,
		H.s,
		"#ffffff",
		"#ffffff",
		"#ece6da",
		A.p,
		"#39424e",
		"#8a6a52",
		"#d9b08c",
		H.p,
		"#f1f1f1",
	];
	let s = 11;
	const rnd = (): number => {
		s = (s * 1103515245 + 12345) & 0x7fffffff;
		return s / 0x7fffffff;
	};
	for (let r = 0; r < 16; r++) {
		for (let c = 0; c < 32; c++) {
			if (rnd() < 0.08) {
				continue;
			}
			x.fillStyle = pal[Math.floor(rnd() * pal.length)]!;
			x.fillRect(c * 8 + 1, r * 16 + 3, 6, 9);
			x.fillStyle = rnd() < 0.5 ? "#d9b08c" : "#8a5a3c";
			x.fillRect(c * 8 + 2, r * 16, 4, 4);
		}
	}
	for (let r = 0; r < 16; r++) {
		x.fillStyle = "rgba(40,50,60,0.25)";
		x.fillRect(0, r * 16 + 13, 256, 3);
	}
}

function drawRibbon(cv: HTMLCanvasElement, H: TeamIdentity): void {
	const x = get2d(cv);
	x.fillStyle = H.p;
	x.fillRect(0, 0, 512, 64);
	x.fillStyle = H.s;
	for (let k = 0; k < 3; k++) {
		x.beginPath();
		x.moveTo(300 + k * 26, 8);
		x.lineTo(316 + k * 26, 8);
		x.lineTo(338 + k * 26, 32);
		x.lineTo(316 + k * 26, 56);
		x.lineTo(300 + k * 26, 56);
		x.lineTo(322 + k * 26, 32);
		x.fill();
	}
	drawBadge(x, H, 40, 32, 28, false);
	x.fillStyle = "#ffffff";
	x.textBaseline = "middle";
	x.font = "700 40px " + FONT;
	x.fillText(H.name, 78, 34);
}

export function createCrowd(): CrowdHandle {
	const crowdCv = document.createElement("canvas");
	crowdCv.width = crowdCv.height = 256;
	const crowdTex = new THREE.CanvasTexture(crowdCv);
	crowdTex.colorSpace = THREE.SRGBColorSpace;
	crowdTex.wrapS = crowdTex.wrapT = THREE.RepeatWrapping;
	crowdTex.anisotropy = 4;
	const crowdTex2 = crowdTex.clone();
	crowdTex2.needsUpdate = true;
	const ribbonCv = document.createElement("canvas");
	ribbonCv.width = 512;
	ribbonCv.height = 64;
	const ribbonTex = new THREE.CanvasTexture(ribbonCv);
	ribbonTex.colorSpace = THREE.SRGBColorSpace;
	ribbonTex.wrapS = THREE.RepeatWrapping;
	ribbonTex.anisotropy = 4;
	return {
		crowdTex,
		crowdTex2,
		ribbonTex,
		repaintCrowd(home: TeamIdentity, away: TeamIdentity): void {
			drawCrowd(crowdCv, home, away);
			crowdTex.needsUpdate = true;
			crowdTex2.needsUpdate = true;
		},
		repaintRibbon(home: TeamIdentity): void {
			drawRibbon(ribbonCv, home);
			ribbonTex.needsUpdate = true;
		},
		animate(now: number, hype: number): void {
			const T = stadiumTuning;
			crowdTex.offset.y =
				Math.sin(now * T.crowdWobbleSpeed) * T.crowdWobbleAmplitude * hype;
			crowdTex2.offset.y =
				Math.sin(now * T.crowdWobbleSpeed + T.crowdWobblePhaseOffset) *
				T.crowdWobbleAmplitude *
				hype;
			ribbonTex.offset.x = now * T.ribbonScrollSpeed;
		},
	};
}
