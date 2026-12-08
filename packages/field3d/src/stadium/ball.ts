import * as THREE from "three";
import type { BallState, Entity } from "../sim.ts";
import { merge } from "../core/merge.ts";
import { stadiumTuning } from "./stadium.tuning.ts";

interface ForearmRig {
	root: THREE.Object3D;
	rFore: THREE.Object3D;
}

interface SocketRig {
	holdBall(position: THREE.Vector3, quaternion: THREE.Quaternion): void;
}

type BallCarrierRig = ForearmRig | SocketRig;

export interface BallPose {
	state: BallState;
	x: number;
	y: number;
	z: number;
	vx: number;
	vy: number;
	vz: number;
}

type BallCarrier = Pick<Entity, "x" | "z" | "face" | "anim">;

export interface BallHandle {
	group: THREE.Group;
	place(
		b: BallPose,
		carrier: BallCarrier | null,
		rig: BallCarrierRig | null,
		passSpin: boolean,
		d: number,
		dt: number,
	): void;
}

function createBallMesh(material: THREE.Material): THREE.Mesh {
	const g = merge([
		{ g: new THREE.SphereGeometry(0.1, 14, 10), c: 0x7b4324, s: [1, 1, 1.68] },
		{
			g: new THREE.CylinderGeometry(0.083, 0.083, 0.016, 12),
			c: 0xffffff,
			p: [0, 0, 0.1],
			r: [Math.PI / 2, 0, 0],
		},
		{
			g: new THREE.CylinderGeometry(0.083, 0.083, 0.016, 12),
			c: 0xffffff,
			p: [0, 0, -0.1],
			r: [Math.PI / 2, 0, 0],
		},
		{
			g: new THREE.BoxGeometry(0.014, 0.012, 0.1),
			c: 0xffffff,
			p: [0, 0.1, 0],
		},
	]);
	const m = new THREE.Mesh(g, material);
	m.castShadow = true;
	return m;
}

export function createBall(
	scene: THREE.Scene,
	material: THREE.Material,
	size = 1,
): BallHandle {
	const group = new THREE.Group();
	group.add(createBallMesh(material));
	group.scale.setScalar(stadiumTuning.ballScale * size);
	scene.add(group);
	const hv = new THREE.Vector3(),
		bq = new THREE.Quaternion(),
		zAxis = new THREE.Vector3(0, 0, 1),
		vv = new THREE.Vector3(),
		q2 = new THREE.Quaternion();
	let spin = 0;

	const placeCarried = (c: BallCarrier, r: BallCarrierRig, d: number): void => {
		const T = stadiumTuning;
		if (c.anim === "hold") {
			group.position.set(c.x + d * T.ballHoldAhead, T.ballHoldHeight, c.z);
			group.rotation.set(Math.PI / 2 - T.ballHoldTilt, 0, 0);
			return;
		}
		if ("holdBall" in r) {
			r.holdBall(group.position, group.quaternion);
			return;
		}
		r.root.updateMatrixWorld(true);
		hv.set(0.02, -0.3, 0.075);
		r.rFore.localToWorld(hv);
		group.position.copy(hv);
		group.rotation.set(0, Math.PI / 2 - c.face, 0);
		if (c.anim === "down") {
			group.position.y = Math.max(T.ballDownMinHeight, hv.y);
		}
	};

	const placeFree = (b: BallPose, passSpin: boolean, dt: number): void => {
		const T = stadiumTuning;
		group.position.set(b.x, Math.max(T.ballMinHeight, b.y), b.z);
		if (b.state === "air" || b.state === "loose" || b.state === "xfer") {
			vv.set(b.vx, b.vy, b.vz);
			const sp = vv.length();
			if (sp > T.ballMinSpinSpeed) {
				vv.multiplyScalar(1 / sp);
				bq.setFromUnitVectors(zAxis, vv);
				spin += dt * (passSpin ? T.ballPassSpinRate : T.ballKickSpinRate);
				if (passSpin) {
					q2.setFromAxisAngle(zAxis, spin);
				} else {
					q2.setFromAxisAngle(hv.set(1, 0, 0), spin);
				}
				group.quaternion.copy(bq).multiply(q2);
			}
		} else {
			group.rotation.set(0, Math.PI / 2, 0);
		}
	};

	return {
		group,
		place(b, carrier, rig, passSpin, d, dt): void {
			group.scale.setScalar(stadiumTuning.ballScale * size);
			const c = carrier && b.state === "held" ? carrier : null;
			if (!c) {
				placeFree(b, passSpin, dt);
				return;
			}
			if (!rig) {
				throw new Error("Ball carrier rig is missing");
			}
			placeCarried(c, rig, d);
		},
	};
}
