import * as THREE from "three";
import { skinnedScale } from "./animator.tuning.ts";
import type { BallGrip, Grip } from "./types.ts";

const NODES = {
	carry: "BallCarry",
	throw: "BallThrow",
	left: "LeftPalm",
	right: "RightPalm",
} as const;
const X_AXIS = new THREE.Vector3(1, 0, 0);

export type Sockets = Record<keyof typeof NODES, THREE.Object3D>;

export function findSockets(model: THREE.Object3D): Sockets {
	const find = (name: string): THREE.Object3D => {
		const node = model.getObjectByName(name);
		if (!node) {
			throw new Error("player.glb has no socket " + name);
		}
		return node;
	};
	return {
		carry: find(NODES.carry),
		throw: find(NODES.throw),
		left: find(NODES.left),
		right: find(NODES.right),
	};
}

interface Held {
	position: THREE.Vector3;
	quaternion: THREE.Quaternion;
}

const other = new THREE.Vector3(),
	tilt = new THREE.Quaternion();

/** The palm sockets give a point only, so a ball between the hands takes its heading from the body. */
function read(
	sockets: Sockets,
	grip: Grip,
	root: THREE.Object3D,
	out: Held,
): void {
	if (grip === "carry" || grip === "throw") {
		sockets[grip].getWorldPosition(out.position);
		sockets[grip].getWorldQuaternion(out.quaternion);
		return;
	}
	sockets.right.getWorldPosition(out.position);
	if (grip === "palms") {
		out.position.add(sockets.left.getWorldPosition(other)).multiplyScalar(0.5);
	}
	root
		.getWorldQuaternion(out.quaternion)
		.multiply(tilt.setFromAxisAngle(X_AXIS, skinnedScale.palmBallTilt));
}

const start: Held = {
	position: new THREE.Vector3(),
	quaternion: new THREE.Quaternion(),
};
const end: Held = {
	position: new THREE.Vector3(),
	quaternion: new THREE.Quaternion(),
};

export function holdAt(
	sockets: Sockets,
	grip: BallGrip,
	root: THREE.Object3D,
	position: THREE.Vector3,
	quaternion: THREE.Quaternion,
): void {
	root.updateMatrixWorld(true);
	read(sockets, grip.from, root, start);
	read(sockets, grip.to, root, end);
	position.copy(start.position).lerp(end.position, grip.mix);
	quaternion.copy(start.quaternion).slerp(end.quaternion, grip.mix);
}
