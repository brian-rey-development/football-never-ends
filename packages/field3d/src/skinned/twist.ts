import * as THREE from "three";

const SPINE_BONES = ["Spine", "Spine1"];
const UP = new THREE.Vector3(0, 1, 0);

/** Turns the chest over the hips on top of whatever the clips posed. */
export class Twist {
	private readonly bones: { bone: THREE.Object3D; posed: THREE.Quaternion }[];
	private readonly parent = new THREE.Quaternion();
	private readonly turn = new THREE.Quaternion();

	constructor(model: THREE.Object3D) {
		this.bones = SPINE_BONES.map((name) => {
			const bone = model.getObjectByName(name);
			if (!bone) {
				throw new Error("player.glb has no bone " + name);
			}
			return { bone, posed: bone.quaternion.clone() };
		});
	}

	/** The mixer only rewrites a bone when its value changes, so the turn is taken off before it runs. */
	release(): void {
		for (const { bone, posed } of this.bones) {
			bone.quaternion.copy(posed);
		}
	}

	apply(angle: number): void {
		for (const { bone, posed } of this.bones) {
			posed.copy(bone.quaternion);
			if (angle === 0) {
				continue;
			}
			bone.parent!.getWorldQuaternion(this.parent);
			this.turn.setFromAxisAngle(UP, -angle / this.bones.length);
			bone.quaternion
				.premultiply(this.parent)
				.premultiply(this.turn)
				.premultiply(this.parent.invert());
		}
	}
}
