import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Look } from "../teams/look.ts";
import type { AnimContext, AnimEntity } from "../types.ts";
import type { RigInfo } from "../types.ts";
import type { PlayerView } from "../types.ts";
import { skinnedScale } from "./animator.tuning.ts";
import { SkinnedAnimator } from "./animator.ts";
import type { PlayerAsset } from "./asset.ts";
import { findSockets, holdAt } from "./ballSocket.ts";
import type { Sockets } from "./ballSocket.ts";
import {
	clothMaterial,
	kitMaterial,
	skinnedHelmetMaterial,
	skinnedJerseyMaterial,
} from "./materials.ts";
import { variantOf } from "./palette.ts";
import { Twist } from "./twist.ts";
import type { BallGrip, ClipName, Layer } from "./types.ts";

type Half = "lower" | "upper";
type Part = "kit" | "jersey" | "cloth" | "helmet";

const BULK: Record<string, number> = {
	OL: 1.13,
	DT: 1.13,
	DE: 1.06,
	TE: 1.04,
	LB: 1.04,
	FB: 1.06,
	WR: 0.95,
	CB: 0.95,
	K: 0.95,
	P: 0.95,
};
const HEIGHT: Record<string, number> = {
	OL: 1.035,
	DT: 1.035,
	K: 0.96,
	P: 0.96,
};
const CLEAT_PREFIX = "Cleat_";
const LINEMEN = new Set(["OL", "DT", "DE"]);

function cleatOf(info: RigInfo): string {
	const h = variantOf(info);
	if (LINEMEN.has(info.pos)) {
		return CLEAT_PREFIX + (h < 7 ? "high" : "mid");
	}
	return CLEAT_PREFIX + (h % 2 === 0 ? "low" : "mid");
}

export class SkinnedRig implements PlayerView {
	readonly root = new THREE.Group();
	private readonly animator: SkinnedAnimator;
	private readonly mixer: THREE.AnimationMixer;
	private readonly actions = new Map<string, THREE.AnimationAction>();
	private readonly meshes = new Map<string, THREE.Mesh>();
	private readonly cleats: THREE.Mesh[] = [];
	private readonly sockets: Sockets;
	private readonly chest: Twist;
	private readonly playing = new Set<THREE.AnimationAction>();
	private readonly asset: PlayerAsset;
	private look: Look | null = null;
	private info: RigInfo | null = null;
	private grip: BallGrip = { from: "carry", to: "carry", mix: 0 };

	constructor(scene: THREE.Scene, asset: PlayerAsset, seedIndex: number) {
		this.asset = asset;
		this.animator = new SkinnedAnimator(seedIndex);
		const model = clone(asset.scene);
		model.traverse((node) => this.adopt(node));
		this.sockets = findSockets(model);
		this.chest = new Twist(model);
		this.mixer = new THREE.AnimationMixer(model);
		this.root.add(model);
		this.root.scale.setScalar(skinnedScale.height);
		scene.add(this.root);
	}

	private adopt(node: THREE.Object3D): void {
		if (!(node instanceof THREE.SkinnedMesh)) {
			return;
		}
		node.castShadow = true;
		node.frustumCulled = false;
		if (node.name.startsWith(CLEAT_PREFIX)) {
			this.cleats.push(node);
		} else {
			this.meshes.set((node.material as THREE.Material).name, node);
		}
	}

	private dress(part: Part, material: THREE.Material): void {
		const mesh = this.meshes.get(part);
		if (!mesh) {
			throw new Error("player.glb has no material " + part);
		}
		mesh.material = material;
	}

	private shoe(material: THREE.Material, wanted: string): void {
		if (!this.cleats.some((cleat) => cleat.name === wanted)) {
			throw new Error("player.glb has no mesh " + wanted);
		}
		for (const cleat of this.cleats) {
			cleat.material = material;
			cleat.visible = cleat.name === wanted;
		}
	}

	setLook(look: Look): void {
		if (this.look === look) {
			return;
		}
		this.look = look;
		this.info = null;
		this.dress("helmet", skinnedHelmetMaterial(look));
	}

	invalidateInfo(): void {
		this.info = null;
	}

	setInfo(info: RigInfo): void {
		if (this.info === info) {
			return;
		}
		if (!this.look) {
			throw new Error("SkinnedRig.setLook must run before setInfo");
		}
		this.info = info;
		const kit = kitMaterial(this.look, info);
		this.dress("kit", kit);
		this.shoe(kit, cleatOf(info));
		this.dress("jersey", skinnedJerseyMaterial(this.look, info));
		this.dress("cloth", clothMaterial(this.look, info));
		const bulk = BULK[info.pos] ?? 1,
			tall = HEIGHT[info.pos] ?? 0.985 + variantOf(info) * 0.004;
		this.root.scale.set(
			skinnedScale.height * bulk,
			skinnedScale.height * tall,
			skinnedScale.height * (1 + (bulk - 1) * 1.4),
		);
	}

	update(e: AnimEntity, dt: number, now: number, ctx: AnimContext): void {
		const frame = this.animator.update(e, dt, now, ctx, this.root.scale.y);
		const used = new Set<THREE.AnimationAction>();
		for (const layer of frame.lower) {
			used.add(this.play("lower", layer));
		}
		for (const layer of frame.upper) {
			used.add(this.play("upper", layer));
		}
		for (const action of this.playing) {
			if (!used.has(action)) {
				action.stop();
				this.playing.delete(action);
			}
		}
		this.chest.release();
		this.mixer.update(0);
		this.grip = frame.ball;
		this.root.position.set(frame.place.x, 0, frame.place.z);
		this.root.rotation.y = Math.PI / 2 - frame.place.face;
		this.chest.apply(frame.twist);
	}

	private action(half: Half, clip: ClipName): THREE.AnimationAction {
		const key = half + ":" + clip,
			hit = this.actions.get(key);
		if (hit) {
			return hit;
		}
		const made = this.mixer.clipAction(this.asset.clips.get(clip)![half]);
		this.actions.set(key, made);
		return made;
	}

	private play(half: Half, layer: Layer): THREE.AnimationAction {
		const action = this.action(half, layer.clip);
		if (!this.playing.has(action)) {
			action.reset().play();
			this.playing.add(action);
		}
		action.weight = layer.weight;
		action.time = layer.time;
		return action;
	}

	holdBall(position: THREE.Vector3, quaternion: THREE.Quaternion): void {
		holdAt(this.sockets, this.grip, this.root, position, quaternion);
	}
}
