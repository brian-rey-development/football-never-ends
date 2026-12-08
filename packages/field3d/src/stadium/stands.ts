import * as THREE from "three";
import type { CrowdHandle } from "./crowd.ts";

export interface StandsHandle {
	wallTeamMaterial: THREE.MeshLambertMaterial;
	setWallColor(color: string): void;
}

export interface StandsDeps {
	scene: THREE.Scene;
	crowd: CrowdHandle;
	boardTexture: THREE.Texture;
}

const RING_SEGMENTS = 96;
const RING_EXPONENT = 0.5;

const ringPoint = (t: number, a: number, b: number): [number, number] => {
	const c = Math.cos(t),
		sn = Math.sin(t),
		e = RING_EXPONENT;
	return [
		a * Math.sign(c) * Math.pow(Math.abs(c), e),
		b * Math.sign(sn) * Math.pow(Math.abs(sn), e),
	];
};

function addBand(
	scene: THREE.Scene,
	a0: number,
	b0: number,
	y0: number,
	a1: number,
	b1: number,
	y1: number,
	mat: THREE.Material,
	ur: number,
	vr: number,
): THREE.Mesh {
	const N = RING_SEGMENTS;
	const pos: number[] = [],
		uv: number[] = [],
		idx: number[] = [];
	for (let i = 0; i <= N; i++) {
		const t = (i / N) * Math.PI * 2,
			p0 = ringPoint(t, a0, b0),
			p1 = ringPoint(t, a1, b1);
		pos.push(p0[0], y0, p0[1], p1[0], y1, p1[1]);
		uv.push((i / N) * ur, 0, (i / N) * ur, vr);
	}
	for (let i = 0; i < N; i++) {
		const k = i * 2;
		idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
	g.setIndex(idx);
	g.computeVertexNormals();
	const m = new THREE.Mesh(g, mat);
	scene.add(m);
	return m;
}

function addBowl(
	scene: THREE.Scene,
	crowd: CrowdHandle,
	wallTeam: THREE.Material,
): void {
	const mCrowd = new THREE.MeshLambertMaterial({
			map: crowd.crowdTex,
			side: THREE.DoubleSide,
		}),
		mCrowd2 = new THREE.MeshLambertMaterial({
			map: crowd.crowdTex2,
			side: THREE.DoubleSide,
		});
	const mWall = new THREE.MeshLambertMaterial({
			color: 0xf3f4f5,
			side: THREE.DoubleSide,
		}),
		mRoof = new THREE.MeshLambertMaterial({
			color: 0xe9edf0,
			side: THREE.DoubleSide,
		}),
		mRib = new THREE.MeshBasicMaterial({
			map: crowd.ribbonTex,
			side: THREE.DoubleSide,
		});
	addBand(scene, 73, 40, 0, 73, 40, 1.8, wallTeam, 1, 1);
	addBand(scene, 73, 40, 1.8, 73.7, 40.7, 2.2, mWall, 1, 1);
	addBand(scene, 73.7, 40.7, 2.2, 100, 67, 16, mCrowd, 46, 2.2);
	addBand(scene, 100, 67, 16, 100, 67, 19.6, mRib, 26, 1);
	addBand(scene, 100, 67, 19.6, 130, 97, 42, mCrowd2, 58, 2.6);
	addBand(scene, 130, 97, 42, 130, 97, 46, wallTeam, 1, 1);
	addBand(scene, 130, 97, 46, 112, 79, 50.5, mRoof, 1, 1);
	addBand(scene, 131, 98, 0, 131, 98, 46, mWall, 1, 1);
}

function addScoreboards(
	scene: THREE.Scene,
	mFrame: THREE.Material,
	boardTexture: THREE.Texture,
): void {
	const mScreen = new THREE.MeshBasicMaterial({ map: boardTexture });
	for (const sg of [-1, 1]) {
		const g = new THREE.Group();
		g.position.set(sg * 124, 60, 0);
		g.rotation.y = (-sg * Math.PI) / 2;
		g.rotation.order = "YXZ";
		g.rotation.x = 0.12;
		const fr = new THREE.Mesh(new THREE.BoxGeometry(62, 27, 2.5), mFrame);
		g.add(fr);
		const scr = new THREE.Mesh(new THREE.PlaneGeometry(58, 23.5), mScreen);
		scr.position.z = 1.3;
		g.add(scr);
		for (const lx of [-22, 22]) {
			const leg = new THREE.Mesh(new THREE.BoxGeometry(2.2, 16, 2.2), mFrame);
			leg.position.set(lx, -21, -1);
			g.add(leg);
		}
		scene.add(g);
	}
}

function addLightTowers(scene: THREE.Scene, mFrame: THREE.Material): void {
	const mLamp = new THREE.MeshBasicMaterial({ color: 0xffffff });
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			const tw = new THREE.Mesh(new THREE.BoxGeometry(1.6, 34, 1.6), mFrame);
			tw.position.set(sx * 108, 64, sz * 84);
			scene.add(tw);
			const bank = new THREE.Group();
			bank.position.set(sx * 107, 82, sz * 83);
			bank.lookAt(0, 20, 0);
			bank.add(new THREE.Mesh(new THREE.BoxGeometry(20, 9, 1.2), mFrame));
			for (let r = 0; r < 3; r++) {
				for (let c = 0; c < 7; c++) {
					const l = new THREE.Mesh(new THREE.CircleGeometry(0.95, 10), mLamp);
					l.position.set(-8.1 + c * 2.7, -2.7 + r * 2.7, 0.65);
					bank.add(l);
				}
			}
			scene.add(bank);
		}
	}
}

export function createStands(deps: StandsDeps): StandsHandle {
	const { scene, crowd, boardTexture } = deps;
	const wallTeamMaterial = new THREE.MeshLambertMaterial({
		color: 0x24386f,
		side: THREE.DoubleSide,
	});
	addBowl(scene, crowd, wallTeamMaterial);
	const mFrame = new THREE.MeshLambertMaterial({ color: 0xeef1f3 });
	addScoreboards(scene, mFrame, boardTexture);
	addLightTowers(scene, mFrame);
	return {
		wallTeamMaterial,
		setWallColor(color: string): void {
			wallTeamMaterial.color.set(color);
		},
	};
}
